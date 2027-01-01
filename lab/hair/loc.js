// One loc: the hairs of one section, what holds them to each other, and the body they make.
//
// A loc is a row of pieces of 2 mm of hair. Which piece a place on a hair belongs to is fixed when that place leaves the skin:
// its number is the growth of an average hair up to that day, plus the way of the hair over the scalp to the middle of its
// section (`run`). So what lay side by side when the section was gathered stays side by side for ever, and the outer hairs
// reach less far into the loc. Pieces with a negative number hold the hair that stood on the head on day 0.
//
// Every hair is one of the clock: it grows, stops, and comes out of the skin. Its root end is then loose inside the loc.
// New hairs bring loose tips. Loose ends wind round their neighbours when something moves the hair. A hold slips open again when
// the loose side of its hair is pulled through, and the more holds that side has, the less often that happens. Everything else about a loc is counted from that: length, width, weight, how far it is locked.
import {Clock} from './clock.js'
import {module} from './days.js'
import {laws as usualLaws,stagesOf} from './laws.js'
import {Life,gate,nightShare,sleeping,washing} from './life.js'
import {exp,pow,rise} from './mathx.js'
import {bell,draw,purposes as P} from './random.js'
import {beginning,copied,drawApart,tools} from './roots.js'
const {PI,ceil,floor,max,min,sqrt}=Math

/** Hair in one piece, for a hair of average speed [mm]. */
export const piece=2
/** Stiffness of hair [MPa]: dry, and wet against dry. @source 04-FIB rows as used in strands/studies/hold.mjs */
const young=4000,wetYoung=.45
/** Loc along which chance stays alike [mm of hair]: about one coil turn. */
const alike=7
/** Days that are handed to the fast program (days.c) at once. */
const chunk=64
/** Share of the hairs that still counts as a loc at its tip. @source assumption: about a dozen hairs still hold together as a thin strand */
export const few=.02
/** Rain that wets hair for the most part [min]. @source calculated: moderate rain brings 5 mm an hour, in ten minutes 40 g on a head, about a third of the weight of its hair, which is what hair can take up */
const soaked=10
/** How each start lays the hair. `order` 0 = loose crowd, 1 = every hair beside the same neighbours. `coil` = hair per mm of loc above 1, as a share of what the
 * free coil of the same hair has: 1 = as in its own coil, 0 = pulled straight. `pulled` = the hair was pulled out of its own coil for it, so its order is a twist that
 * water works on. `steady` and `opens` as in `retwists`: strands that lie round each other hold each other; a braid and an interlock are looped through themselves, so water does not open them.
 * @source assumption, read off photos of fresh starts of 4C hair (free coil 2.59 mm of hair per mm): a comb coil has about 2.1, two-strand twists 1.6, braids 1.35, palm rolled 1.7, interlocked 1.3 */
export const starts=[{name:'Comb coils',order:.95,coil:.69},{name:'Two-strand twists',order:.9,coil:.377,pulled:1,steady:.8,opens:1},{name:'Braids',order:.95,coil:.22,pulled:1,steady:.8,opens:0},{name:'Palm rolled',order:.8,coil:.44,pulled:1,steady:0,opens:1},{name:'Interlocked',order:.8,coil:.19,pulled:1,steady:.8,opens:0},{name:'Left alone',order:0,coil:.88}]
/** What a retwist makes of loose hair. `steady` = share of the shortening in a wash that it keeps away: an interlocked root is a knot, a rolled one is a single twist that nothing holds.
 * `opens` = share of the law `untwist` that acts on it: a wash opens a roll (06-P09), but the loops of an interlock only the way back through them opens; it stays neat 4 to 8 times longer (06-I11).
 * `reach` = loc below the new growth that is rolled with it [mm]: "the new growth plus about the first inch of mature loc" (06-P03, trade article); the comb is taken to do the same,
 * an interlock pulls the loc through its base and turns only the new growth. The first three are the choices of `retwistBy`; fingers twist like a comb, because no difference was found.
 * @source `order`, `coil` and `steady` are assumptions, read off photos of fresh retwists of 4C hair */
export const retwists=[{name:'Palm roll',order:.9,coil:.19,steady:0,opens:1,reach:25},{name:'Comb twist',order:.9,coil:.25,steady:0,opens:1,reach:25},{name:'Interlock',order:.9,coil:.126,steady:.8,opens:0,reach:0},{name:'Finger twist',order:.9,coil:.25,steady:0,opens:1,reach:25}]

// Lists in the memory of days.c, in the same order as there.
const settings=['day','size','from','fallen','lost','lostMm','cutMm','farthest','g0','night','own','wide','rest','newHair','wind','windShare','loops','loss','tail','stir','squash','pack','packLoose','packCoil','packLocked','packHold','stiffen','shrink','untwist','drawIn','endFree','half','ways']
/** Counts that only this file keeps, behind the ways of twisting in the same list. */
const tallies={slid:60,broke:61}
const holes=['run','area','first','born','stops','falls','next','speed','generation','out','chance','full','bornAt','stopAt','gone','cutOff','cutAt','natural']
const pieces=['hairs','hair','volume','tips','roots','tipTurns','rootTurns','holds','order','packing','contour','added','steady','opens','ownCoil','style','luck','force','held','gain','mess','slips','deep','keep','pass','fit','up','down','wound']
const fallen=['k','gen','tip','root','speed','born','old','chance','loose','age','broken','free']
const fieldOf=Object.freeze(Object.fromEntries(fallen.map((name,i)=>[name,i])))
/** Friction of wet hair with conditioner against wet hair without it. @source 03-FRI-032, 0.67 to 0.75, three hairs of one head; 0.61 for a cream rinse on bleached hair (03-FRI-037) */
const conditioned=.71
/** Hair between two places [mm] of a hair that grew `speed` mm per mm of the average hair. What stood on the head on day 0 (below `run`) is counted as it is. @param {boolean} old - it stood on the head on day 0 */
export const mmBetween=(tip,root,speed,old,run)=>old?max(0,min(run,root)-tip)+speed*max(0,root-max(tip,run)):speed*(root-tip)
/** Before a retwist the roots are opened strand by strand, and afterwards every hair is turned to its own loc. */
const forTwist={over:tools[1].over,gathered:true}
const twists=e=>e.kind==='retwist'||e.kind==='interlock'
const at=Object.freeze(Object.fromEntries(settings.map((name,i)=>[name,i]))),settingRoom=64,strokeSize=5,dayStart=3,daySize=dayStart+4*strokeSize

/** The fast program, one for all locs of a page or a worker: a browser keeps gigabytes of addresses free for each and allows about a hundred.
 * A loc has lists of its own and lends them to the program while it works, see `#with`. */
let program=null

export class Loc{
 #own=null;#s;#f;#g;#d;#room=0;#goneRoom=0;#new=[];#acts=new Map();#nights=new Map();#given
 /**
  * @param {object} o
  * @param {number} o.seed - number of the head @param {number} [o.id] - number of the section @param {object} o.values - values of the person
  * @param {number} o.count - holes in the section @param {ArrayLike<number>} [o.who] - their numbers on the head @param {ArrayLike<number>} [o.wide] @param {ArrayLike<number>} [o.thin] - width and thickness of their hair [um]
  * @param {ArrayLike<number>} [o.run] - way of every hair over the scalp to its loc [mm] @param {ArrayLike<number>} [o.area] - speed of its place and colour @param {ArrayLike<number>} [o.thick] - thickness of its hair @param {ArrayLike<number>} [o.time] - growing time at its place, all against the mean of the head, see `speedsOf` in loose.js; without `thick` the mean of these holes counts
  * @param {object} [o.near] - which of its holes stand near which neighbour, `bordersOf` in roots.js; without it no hair crosses to another loc
  * @param {number[]} [o.normal] - direction out of the skin @param {Life} [o.life] - habits, shared by all locs of a head @param {object[]} [o.care] - what happens to this loc on certain days, see care.js @param {object} [o.laws] - other free numbers @param {object} [o.growth] - growth of the average hair, shared by all locs
  * @param {Loc} [o.same] - the same section on day 0, made before without any care: its hairs are copied instead of being drawn again (for other habits or other laws)
  * @param {Loc} [o.from] - the same loc on a later day: everything is copied as it is. What both lists of care have up to that day must be the same
  * @param {object} [o.state] - `state` of the same loc, grown somewhere else; what holds for `from` holds here too
  */
 constructor(o){
  const {seed,id=0,values,count,who,wide,thin,run,area,thick,time,near=null,normal=[0,0,1],life,care=[],laws={},growth,same,from:past,state=past?.state}=o
  this.seed=seed;this.id=id;this.values=values;this.count=count;this.near=near;this.normal=normal;this.care=care;this.laws={...usualLaws,...laws};this.life=life??new Life({seed,values,care:care.filter(e=>e.head)});this.start=starts[values.start]??starts[0];this.#given={...o,from:undefined,state:undefined}
  for(const e of care)if(e.kind==='sleep')this.#nights.set(e.day,e);else if(e.kind!=='habits'){if(!this.#acts.has(e.day))this.#acts.set(e.day,[]);this.#acts.get(e.day).push(e)}
  this.who=who??Int32Array.from({length:count},(_,k)=>k);const w=k=>(wide?wide[k]:98)/1000,t=k=>(thin?thin[k]:58)/1000,section=Float64Array.from({length:count},(_,k)=>PI/4*w(k)*t(k));let mean=0;for(const a of section)mean+=a/count
  this.clock=new Clock({seed,values,count,who:this.who,area,thick:thick??Float64Array.from(section,a=>sqrt(a/mean)),time,growth,same:(state??same)?.clock})
  /** What hands have separated so far, for every neighbour: see `beginning` in roots.js. */
  this.apart=near?state?.apart?.map(copied)??beginning(near):[]
  if(state){this.#fit(state.room,state.goneRoom);state.own.forEach((l,i)=>this.#own[i].set(l));return}
  // Length of the hair of every hole on day 0: nothing is longer than `startMm`, many hairs are broken off below that, and a young hair is shorter still.
  const first=same?same.first:Float64Array.from({length:count},(_,k)=>this.clock.phase(k)===4?0:min(values.startMm*pow(draw(seed,P.cut,this.who[k]),values.startUneven),this.clock.made(k)))
  let low=0,high=0;for(let k=0;k<count;k++){const r=run?run[k]:0;low=min(low,r-first[k]);high=max(high,r)}
  const from=floor(low/piece)-1,L=this.laws,rest=max(1.02,1/values.coilRise),begun=1+(rest-1)*this.start.coil,now={day:0,size:ceil(high/piece)+1-from,from,farthest:high,night:nightShare(normal,values),own:exp(L.luckLoc*bell(seed,P.loc,id)),wide:2*sqrt(mean/PI),rest,newHair:values.newHairMm,half:stagesOf.halfLocked,...L}
  this.#fit(now.size,64)
  for(const name of settings)this.#s[at[name]]=now[name]??0
  retwists.forEach((r,i)=>{[r.order,1+(rest-1)*r.coil,r.steady,r.opens,r.reach].forEach((x,j)=>{this.#s[at.ways+5*i+j]=x})})
  this.run.set(run??new Float64Array(count));this.area.set(section);this.first.set(first);this.cutAt.fill(-1e18);this.#lucky(0);for(let k=0;k<count;k++)this.#hole(k)
  for(let i=0;i<now.size;i++){
   const old=from+i<0,o=old?this.start.order:0,twisted=old&&this.start.pulled;this.order[i]=o;this.packing[i]=L.packLoose+(L.packCoil-L.packLoose)*o;this.contour[i]=old?begun:rest;this.ownCoil[i]=old&&!twisted?begun:rest
   if(twisted){this.added[i]=o;this.steady[i]=this.start.steady;this.opens[i]=this.start.opens}
  }
  this.#with(x=>{for(let k=0;k<count;k++)if(first[k]>0)x.first(k,this.clock.made(k)>first[k]+1e-9?1:0)});this.#today()
 }
 /** Everything this loc is today, as plain lists. They are the ones it works with, so copy them or send them to another worker. */
 get state(){return {room:this.#room,goneRoom:this.#goneRoom,own:this.#own,clock:this.clock.state,apart:this.apart}}
 /** The same for later: copied, and without spare room. Give it to `new Loc({...same options, state})` to come back to this day. */
 copy(){
  const n=this.#s[at.fallen],room=this.size,goneRoom=max(64,n+1),[settings,ofHoles,ofPieces,ofFallen]=this.#own,own=[settings.slice(),ofHoles.slice(),new Float64Array(pieces.length*room),new Float64Array(fallen.length*goneRoom)]
  pieces.forEach((_,i)=>own[2].set(ofPieces.subarray(i*this.#room,i*this.#room+room),i*room));fallen.forEach((_,i)=>own[3].set(ofFallen.subarray(i*this.#goneRoom,i*this.#goneRoom+n),i*goneRoom))
  const {factor,time,touched,...lists}=this.clock.state;for(const name of Object.keys(lists))if(name!=='day')lists[name]=lists[name].slice()
  return {room,goneRoom,own,clock:{...lists,factor,time,touched:touched.map(([who,list])=>[who,[...list]])},apart:this.apart.map(copied)}
 }
 /** The same loc on the same day with other things to come. @param {{life:Life,care:object[]}} o - both must be the same as before up to this day */
 with({life,care}){return new Loc({...this.#given,life,care,from:this})}
 /** Makes the lists longer when more pieces or more fallen hairs need room. */
 #fit(room,goneRoom){
  const old=this.#own,was=this.#room,gone=this.#goneRoom,own=[old?.[0]??new Float64Array(settingRoom),old?.[1]??new Float64Array(holes.length*this.count),new Float64Array(pieces.length*room),new Float64Array(fallen.length*goneRoom)]
  if(old){pieces.forEach((_,i)=>own[2].set(old[2].subarray(i*was,(i+1)*was),i*room));fallen.forEach((_,i)=>own[3].set(old[3].subarray(i*gone,(i+1)*gone),i*goneRoom))}
  this.#own=own;this.#room=room;this.#goneRoom=goneRoom;this.#name(own);if(old)this.#lucky(was)
 }
 /** Gives every part of the lists its name. */
 #name([settings,ofHoles,ofPieces,ofFallen]){
  const n=this.count,m=this.#room;this.#s=settings;this.#f=ofFallen;holes.forEach((name,i)=>{this[name]=ofHoles.subarray(i*n,(i+1)*n)});pieces.forEach((name,i)=>{this[name]=ofPieces.subarray(i*m,(i+1)*m)})
 }
 /** Does something with the lists in the memory of the fast program, and brings them back. */
 #with(work){
  const x=program??=new WebAssembly.Instance(module,{}).exports,own=this.#own,more=x.place(this.count,this.#room,this.#goneRoom,chunk)-x.memory.buffer.byteLength;if(more>0)x.memory.grow(ceil(more/65536))
  const list=(which,length)=>new Float64Array(x.memory.buffer,x.where(which),length),lent=own.map((l,i)=>{const there=list(i,l.length);there.set(l);return there});this.#g=list(4,chunk+2);this.#d=list(5,chunk*daySize);this.#name(lent)
  try{return work(x)}finally{own.forEach((l,i)=>l.set(lent[i]));this.#name(own);this.#g=this.#d=null}
 }
 /** Chance of every place along the loc, from piece `i` on. */
 #lucky(i){
  const L=this.laws;for(;i<this.#room;i++){const q=((this.#s[at.from]+i)*piece+1)/alike,a=floor(q),f=rise(q-a,0,1),z=((1-f)*bell(this.seed,P.place,this.id,a)+f*bell(this.seed,P.place,this.id,a+1))/sqrt((1-f)*(1-f)+f*f);this.luck[i]=exp(L.luckPiece*z-L.luckPiece*L.luckPiece/2)}
 }
 /** Hands the present hair of hole k to the fast program. */
 #hole(k){
  const c=this.clock,g=c.growth;for(const name of ['born','stops','falls','next','speed','generation'])this[name][k]=c[name][k]
  this.chance[k]=draw(this.seed,P.hold,this.who[k],c.generation[k]);this.bornAt[k]=g.at(c.born[k]);this.stopAt[k]=g.at(c.stops[k]);this.full[k]=0
 }
 /** Writes one day for the fast program: water, twisting, friction against the usual one, and up to four kinds of strokes. */
 #write(q,{wet=0,twist=0,slick=1,strokes}){
  const L=this.laws,d=this.#d;d.fill(0,q,q+daySize);d[q]=wet;d[q+1]=twist;d[q+2]=slick;q+=dayStart
  for(const s of strokes){const rubs=s.rubs*gate(s.grip);if(!(rubs>0))continue;d[q]=rubs;d[q+1]=s.kPa/1000/(L.soft*.1*young*(s.wet?wetYoung:1));d[q+2]=s.wet?L.bundleWet:L.bundleDry;d[q+3]=s.deep===Infinity?0:s.deep;d[q+4]=s.kind==='night'?1:0;q+=strokeSize}
 }
 /** Hands growth and strokes of these days to the fast program. An act on a certain day takes the place of the same habit on that day. */
 #days(from,end){
  const g=this.clock.growth;this.#s[at.g0]=from;for(let i=0;i<=end-from+1;i++)this.#g[i]=g.at(from+i)
  for(let i=0;i<end-from;i++){
   const day=from+i,acts=this.#acts.get(day+1),night=this.#nights.get(day+1);let {washed,retwisted,by,strokes}=this.life.on(day)
   if(washed&&acts?.some(e=>e.kind==='wash')){washed=false;strokes=strokes.filter(s=>s.deep===Infinity&&s.kind!=='squeeze')}
   if(retwisted&&acts?.some(twists))retwisted=false
   if(night){const v=this.life.at(day),share=nightShare(this.normal,v,night.side);strokes=strokes.map(s=>s.kind==='night'?{...sleeping(v,{cover:night.cover,hours:night.hours,luck:this.life.luck(day)*share}),kind:'this night'}:s)}
   this.#write(i*daySize,{wet:washed?1:0,twist:retwisted?by+1:0,strokes})
  }
 }
 /** Goes to a later day. What was asked for on a day is done at its end, in the order of the list. */
 to(day){
  const c=this.clock,g=c.growth
  while(this.day<day){
   if(this.near&&this.life.partedBefore(this.day))this.separate(forTwist)
   const from=this.day,end=min(day,from+chunk,this.near?this.life.nextParting(from):Infinity,...[...this.#acts.keys()].filter(d=>d>from)),need=ceil((g.at(end)+this.#s[at.farthest])/piece)+2-this.#s[at.from];if(need>this.#room)this.#fit(2*need,this.#goneRoom)
   const full=this.#with(x=>{
    this.#days(from,end)
    for(let done=0,r;(r=x.go(end,done));){
     if(r===2)return true
     if(r!==1)throw new Error('The loc has outgrown its pieces')
     c.to(this.day+1,k=>{x.last(k);this.#new.push(k)});for(const k of this.#new)this.#hole(k);this.#new.length=0;done=1
    }
    return false
   })
   if(full)this.#fit(this.#room,2*this.#goneRoom);else{if(this.near&&this.life.partedAfter(this.day))this.separate();this.#today()}
  }
  c.to(this.day);return this
 }
 /** What was asked for on the present day. */
 #today(){for(const e of this.#acts.get(this.day)??[])this.happen(e)}
 /** Strokes now, on the present day. @param {{wet?:number,slick?:number,strokes:object[]}} o - how far the hair is wet, 0 to 1; friction of hair on hair against the usual one; strokes as in life.js */
 act(o){this.#with(x=>{this.#write(0,o);x.act()});return this}
 /** Does one act now, on the present day. @param {object} e - event as in events.js: kind and options; `hairs` counts the hairs of this loc, `holes` names them */
 happen(e){
  const c=this.clock,v=this.life.at(this.day);c.to(this.day)
  if(e.kind==='wash'){
   this.act({wet:1,strokes:washing(v,e)})
   // Conditioner is worked through the length after the shampoo: once more the squeezing, with hair that slides.
   if(e.product===2)this.act({wet:1,slick:conditioned,strokes:washing(v,e).slice(1)})
   if(v.separateBy>1)this.separate()
  }else if(e.kind==='rain')this.act({wet:1-exp(-e.minutes/soaked),strokes:[]})
  else if(e.kind==='separate'){if(!e.after||v.separateBy>(e.after==='wash'?1:0))this.separate({force:e.force,lift:e.liftMm,over:tools[e.tool??0].over,from:e.from})}
  else if(twists(e)){if(v.separateBy>0)this.separate(forTwist);this.#with(x=>x.retwist(e.kind==='interlock'?2:[0,1,3][e.how??0]))}
  else if(e.kind==='cut')this.cut(e.fromTipMm)
  else if(e.kind==='pluck'||e.kind==='shed'||e.kind==='childbirth'){
   const hit=c.happen(e);if(this.#s[at.fallen]+hit.length+1>=this.#goneRoom)this.#fit(this.#room,2*(this.#goneRoom+hit.length))
   for(const k of hit)this.#hole(k);if(e.kind==='pluck')this.#with(x=>{for(const k of hit)x.pluck(k,e.away??0)})
  }else if(e.kind==='snap'){
   const left=k=>Array.isArray(e.leftMm)?e.leftMm[e.holes.indexOf(k)]:e.leftMm,hit=c.pick(e,k=>this.lengthOf(k)>left(k)+1e-6);if(this.#s[at.fallen]+hit.length+1>=this.#goneRoom)this.#fit(this.#room,2*(this.#goneRoom+hit.length))
   this.#with(x=>{for(const k of hit)x.snap(k,this.placeOn(k,left(k)),e.away??0)})
  }else throw new Error(`A loc does not know what "${e.kind}" is.`)
  return this
 }
 /** Cuts so much off the end, measured along the loc [mm]. More than the loc is long leaves only what stands on the skin. */
 cut(mm){
  const x=this.placeFromTip(mm),g=this.clock.growth;this.#with(p=>{this.#s[at.g0]=this.day;this.#g[0]=g.at(this.day);p.cut(x)});return this
 }
 /** A hand separates this loc from its neighbours, today: see `drawApart` in roots.js. A hair of this loc that breaks leaves a stub, and what came off stays with the neighbour.
  * @param {{force?:number,lift?:number,over?:number,from?:string[],gathered?:boolean}} [o] @returns {{slid:object[],broke:object[],left:object[]}} what became of every hair that crossed
  */
 separate(o){
  if(!this.near)return {slid:[],broke:[],left:[]}
  const done=drawApart(this,o),{slid,broke}=done;if(!slid.length&&!broke.length)return done
  const n=this.#s[at.fallen];if(n+broke.length+1>=this.#goneRoom)this.#fit(this.#room,2*(this.#goneRoom+broke.length))
  // A hair that is drawn out of the neighbour is this loc's own again, and that end of it is loose. One that is drawn out of this loc stays with the neighbour.
  this.#with(p=>{
   const gone=[]
   for(const h of slid)if(h.force>h.ownForce)gone.push([h.q,-Infinity,Infinity]);else if(h.kind==='fallen')this.#unwind(this.roots,this.rootTurns,this.fallenAt(h.q,'root')-1e-6);else this.#unwind(this.tips,this.tipTurns,h.tip)
   for(const h of broke)if(h.kind!=='young')gone.push(h.kind==='fallen'?[h.q,h.at,Infinity]:[h.q,-Infinity,h.at])
   // From the end of their list on, because a fallen hair that goes gives its number to the last one.
   for(const g of gone.sort((a,b)=>b[0]-a[0]))p.clip(...g);for(const h of broke)if(h.kind==='young')p.snap(h.hole,h.at,1)
  })
  this.#s[tallies.slid]+=slid.length;this.#s[tallies.broke]+=broke.length;return done
 }
 /** One loose end of a piece is free again: the mean windings of the ends there fall. */
 #unwind(ends,turns,x){const i=max(0,min(this.size-1,floor(x/piece+1e-9)-this.#s[at.from]));if(ends[i]>0)turns[i]*=max(0,1-1/ends[i])}
 /** Hairs that a hand drew out of a neighbour, and hairs that broke while it did, since day 0. */
 get parted(){return {slid:this.#s[tallies.slid],broke:this.#s[tallies.broke]}}
 /** First piece of the loc: where at least a few hairs lie beside each other. What is longer stands alone. */
 get end(){let most=0,i=0;for(let j=0;j<this.size;j++)most=max(most,this.hairs[j]);while(i<this.size-1&&this.hairs[i]<max(4,few*most))i++;return i}
 /** Place that lies so far from the end of the loc [mm along the loc]. */
 placeFromTip(mm){
  const top=this.skin;for(let i=this.end,left=mm;i<this.size;i++){const from=this.at(i),part=min(piece,top-from);if(part<=0)break;const long=part/this.contour[i];if(left<long)return from+left*this.contour[i];left-=long}
  return top
 }
 /** The new growth is combed together, stretched and turned into the loc, today, in the usual way of this person. */
 retwist(){this.#with(x=>x.retwist(this.life.at(this.day).retwistBy));return this}
 /** Ages of the head [days] at which this loc was washed and retwisted so far, by habit or because somebody asked for it. */
 get past(){
  const day=this.day,b=this.life.before(day,true),done=(list,is)=>{const asked=this.care.filter(e=>e.day<=day&&is(e)).map(e=>e.day);return [...list.map(d=>d+1).filter(d=>!asked.includes(d)),...asked].sort((x,y)=>x-y)}
  return {washes:done(b.washes,e=>e.kind==='wash'),retwists:done(b.retwists,twists)}
 }
 get day(){return this.#s[at.day]}
 get size(){return this.#s[at.size]}
 /** Hairs that came out or were cut off whole, and the length of those that came out [mm]. */
 get lost(){return this.#s[at.lost]}
 get lostMm(){return this.#s[at.lostMm]}
 /** Hair that was cut off [mm]. */
 get cutMm(){return this.#s[at.cutMm]}
 /** Place of the tip of the hair that stands in hole k, and of the place where it leaves the skin. */
 tipOf(k){return max((this.#old(k)?-this.first[k]:max(0,this.bornAt[k]))+this.run[k],this.cutAt[k])}
 rootOf(k){const c=this.clock;return max((c.stops[k]<=0?0:c.growth.at(min(this.day,c.stops[k])))+this.run[k],this.tipOf(k))}
 #old(k){const c=this.clock;return c.generation[k]===0&&this.first[k]>0&&c.born[k]<0}
 /** Length of the hair that stands in hole k today [mm], 0 for an empty hole. */
 lengthOf(k){const c=this.clock;return this.out[k]||c.generation[k]<0||c.born[k]>this.day?0:mmBetween(this.tipOf(k),this.rootOf(k),c.speed[k],this.#old(k),this.run[k])}
 /** Place on the hair of hole k that lies so far from the skin [mm along the hair]. */
 placeOn(k,mm){const s=this.clock.speed[k],top=this.rootOf(k),x=top-mm/s,r=this.run[k];return max(this.tipOf(k),this.#old(k)&&x<r?r-(mm-s*max(0,top-r)):x)}
 /** Place where piece i begins, tip side [mm]. */
 at(i){return (this.#s[at.from]+i)*piece}
 /** Hairs that came out of the skin and are still in the loc: hole, generation, places of tip and root end, speed; `old` = it stood on the head on day 0; `loose` = it has no hold yet; `broken` = only its outer part, the rest still stands. */
 get fallen(){const n=this.#s[at.fallen],m=this.#goneRoom,f=this.#f;return Array.from({length:n},(_,q)=>{const o={};fallen.forEach((name,i)=>{o[name]=f[i*m+q]});o.old=o.old>0;o.loose=o.loose>0;o.broken=o.broken>0;return o})}
 /** How many fallen hairs are still in the loc, and one number of the list `fallen` for hair q of it. */
 get fallenCount(){return this.#s[at.fallen]}
 fallenAt(q,name){return this.#f[fieldOf[name]*this.#goneRoom+q]}
 /** Growth of the average hair since day 0: place of the skin in the numbers of the pieces [mm]. */
 get skin(){return this.clock.growth.at(this.day)}
 /** Body of every piece from the tip to the skin: length along the loc and width [mm], free length of a hair between two holds [mm]. What lies on the scalp on its way to the loc (places above `skin`) is no part of it. */
 body(){
  const out=[],top=this.skin;for(let i=0;i<this.size;i++){const x=this.at(i),part=min(1,(top-x)/piece);if(!(this.hairs[i]>.5)||part<=0)continue;const long=piece*part/this.contour[i],wide=sqrt(4*this.volume[i]/(PI*this.packing[i]*piece/this.contour[i]));out.push({i,place:x,long,wide,free:1/max(1e-9,this.holds[i]),holds:this.holds[i],order:this.order[i],packing:this.packing[i],contour:this.contour[i],hairs:this.hairs[i]})}
  return out
 }
 /** Numbers of the loc, counted from its hairs. */
 counts(){
  const b=this.body(),length=b.reduce((s,p)=>s+p.long,0),volume=this.volume.subarray(0,this.size).reduce((s,x)=>s+x,0),c=this.clock;let standing=0,growing=0
  for(let k=0;k<this.count;k++)if(!this.out[k]&&c.generation[k]>=0&&c.born[k]<=this.day){standing++;if(this.day<c.stops[k])growing++}
  const share=test=>b.reduce((s,p)=>s+(test(p)?p.long:0),0)/length
  return {day:this.day,length,width:sqrt(4*b.reduce((s,p)=>s+p.wide*p.wide*PI/4*p.long,0)/PI/length),grams:1.3*volume/1000,hairs:standing+this.#s[at.fallen],standing,growing,held:this.#s[at.fallen],lost:this.lost,
   loose:share(p=>p.free>stagesOf.halfLocked),half:share(p=>p.free<=stagesOf.halfLocked&&p.free>stagesOf.locked),locked:share(p=>p.free<=stagesOf.locked)}
 }
}
