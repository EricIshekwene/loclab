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
import {Life,gate,nightShare} from './life.js'
import {exp,pow,rise} from './mathx.js'
import {bell,draw,purposes as P} from './random.js'
const {PI,ceil,floor,max,min,sqrt}=Math

/** Hair in one piece, for a hair of average speed [mm]. */
export const piece=2
/** Stiffness of hair [MPa]: dry, and wet against dry. @source 04-FIB rows as used in strands/studies/hold.mjs */
const young=4000,wetYoung=.45
/** Loc along which chance stays alike [mm of hair]: about one coil turn. */
const alike=7
/** Days that are handed to the fast program (days.c) at once. */
const chunk=64
/** How each start lays the hair. `order` 0 = loose crowd, 1 = every hair beside the same neighbours. `coil` = hair per mm of loc above 1, as a share of what the
 * free coil of the same hair has: 1 = as in its own coil, 0 = pulled straight. `pulled` = the hair was pulled out of its own coil for it. @source assumption, read off photos of fresh
 * starts of 4C hair (free coil 2.59 mm of hair per mm): a comb coil has about 2.1, two-strand twists 1.6, braids 1.35, palm rolled 1.7, interlocked 1.3 */
export const starts=[{name:'Comb coils',order:.95,coil:.69},{name:'Two-strand twists',order:.9,coil:.377,pulled:1},{name:'Braids',order:.95,coil:.22,pulled:1},{name:'Palm rolled',order:.8,coil:.44,pulled:1},{name:'Interlocked',order:.8,coil:.19,pulled:1},{name:'Left alone',order:0,coil:.88}]
/** What a retwist makes of loose hair. `steady` = share of the shortening in a wash that it keeps away: an interlocked root is a knot, a rolled one is a single twist that nothing holds.
 * `opens` = share of the law `untwist` that acts on it: a wash opens a roll (06-P09), but the loops of an interlock only the way back through them opens; it stays neat 4 to 8 times longer (06-I11).
 * `reach` = loc below the new growth that is rolled with it [mm]: "the new growth plus about the first inch of mature loc" (06-P03, trade article); the comb is taken to do the same,
 * an interlock pulls the loc through its base and turns only the new growth. @source `order`, `coil` and `steady` are assumptions, read off photos of fresh retwists of 4C hair */
export const retwists=[{name:'Palm roll',order:.9,coil:.19,steady:0,opens:1,reach:25},{name:'Comb twist',order:.9,coil:.25,steady:0,opens:1,reach:25},{name:'Interlock',order:.9,coil:.126,steady:.8,opens:0,reach:0}]

// Lists in the memory of days.c, in the same order as there.
const settings=['day','size','from','fallen','lost','lostMm','farthest','g0','night','own','wide','rest','newHair','twisted','wind','windShare','loops','loss','tail','stir','squash','pack','packLoose','packCoil','packLocked','packHold','stiffen','shrink','drawIn','endFree','half','keepOrder','keepContour','keepSteady','untwist','reach','begun']
const holes=['run','area','first','born','stops','falls','next','speed','generation','out','chance','full','bornAt','stopAt','gone']
const pieces=['hairs','hair','volume','tips','roots','tipTurns','rootTurns','holds','order','packing','contour','luck','force','held','gain','mess','slips','deep','keep','pass','fit','up','down']
const fallen=['k','gen','tip','root','speed','born','old','chance','loose','age']
const at=Object.freeze(Object.fromEntries(settings.map((name,i)=>[name,i]))),settingRoom=48,strokeSize=5,daySize=2+4*strokeSize

/** The fast program, one for all locs of a page or a worker: a browser keeps gigabytes of addresses free for each and allows about a hundred.
 * A loc has lists of its own and lends them to the program while it works, see `#with`. */
let program=null

export class Loc{
 #own=null;#s;#f;#g;#d;#room=0;#goneRoom=0;#new=[]
 /**
  * @param {object} o
  * @param {number} o.seed - number of the head @param {number} [o.id] - number of the section @param {object} o.values - values of the person
  * @param {number} o.count - holes in the section @param {ArrayLike<number>} [o.who] - their numbers on the head @param {ArrayLike<number>} [o.wide] @param {ArrayLike<number>} [o.thin] - width and thickness of their hair [um]
  * @param {ArrayLike<number>} [o.run] - way of every hair over the scalp to its loc [mm] @param {ArrayLike<number>} [o.area] - speed of the area against the mean of the head
  * @param {number[]} [o.normal] - direction out of the skin @param {Life} [o.life] - habits, shared by all locs of a head @param {object} [o.laws] - other free numbers @param {object[]} [o.touched] - hairs that were plucked or shocked @param {object} [o.growth] - growth of the average hair, shared by all locs
  * @param {Loc} [o.same] - the same section on day 0, made before: its hairs are copied instead of being drawn again (for other habits or other laws)
  */
 constructor({seed,id=0,values,count,who,wide,thin,run,area,normal=[0,0,1],life,laws={},touched=[],growth,same}){
  this.seed=seed;this.id=id;this.values=values;this.count=count;this.laws={...usualLaws,...laws};this.life=life??new Life({seed,values});this.start=starts[values.start]??starts[0]
  this.who=who??Int32Array.from({length:count},(_,k)=>k);const w=k=>(wide?wide[k]:98)/1000,t=k=>(thin?thin[k]:58)/1000,section=Float64Array.from({length:count},(_,k)=>PI/4*w(k)*t(k));let mean=0;for(const a of section)mean+=a/count
  this.clock=new Clock({seed,values,count,who:this.who,area,thick:Float64Array.from(section,a=>sqrt(a/mean)),touched,growth,same:same?.clock})
  // Length of the hair of every hole on day 0: nothing is longer than `startMm`, many hairs are broken off below that, and a young hair is shorter still.
  const first=same?same.first:Float64Array.from({length:count},(_,k)=>this.clock.phase(k)===4?0:min(values.startMm*pow(draw(seed,P.cut,this.who[k]),values.startUneven),this.clock.made(k)))
  let low=0,high=0;for(let k=0;k<count;k++){const r=run?run[k]:0;low=min(low,r-first[k]);high=max(high,r)}
  const from=floor(low/piece)-1,L=this.laws,rest=max(1.02,1/values.coilRise),keep=retwists[values.retwistBy]??retwists[0],now={day:0,size:ceil(high/piece)+1-from,from,farthest:high,night:nightShare(normal,values),own:exp(L.luckLoc*bell(seed,P.loc,id)),wide:2*sqrt(mean/PI),rest,newHair:values.newHairMm,twisted:this.start.pulled??0,half:stagesOf.halfLocked,keepOrder:keep.order,keepContour:1+(rest-1)*keep.coil,keepSteady:keep.steady,reach:keep.reach,begun:1+(rest-1)*this.start.coil,...L,untwist:L.untwist*keep.opens}
  this.#fit(now.size,64)
  for(const name of settings)this.#s[at[name]]=now[name]??0
  this.run.set(run??new Float64Array(count));this.area.set(section);this.first.set(first);this.#lucky(0);for(let k=0;k<count;k++)this.#hole(k)
  for(let i=0;i<now.size;i++){const begun=from+i<0,o=begun?this.start.order:0;this.order[i]=o;this.packing[i]=L.packLoose+(L.packCoil-L.packLoose)*o;this.contour[i]=begun?now.begun:rest}
  this.#with(x=>{for(let k=0;k<count;k++)if(first[k]>0)x.first(k,this.clock.made(k)>first[k]+1e-9?1:0)})
 }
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
 /** Hands growth and strokes of these days to the fast program. */
 #days(from,end){
  const g=this.clock.growth,L=this.laws,d=this.#d;this.#s[at.g0]=from;for(let i=0;i<=end-from+1;i++)this.#g[i]=g.at(from+i)
  d.fill(0);for(let i=0;i<end-from;i++){
   const {washed,retwisted,strokes}=this.life.on(from+i);let q=i*daySize;d[q++]=washed?1:0;d[q++]=retwisted?1:0
   for(const s of strokes){const rubs=s.rubs*gate(s.grip);if(!(rubs>0))continue;d[q]=rubs;d[q+1]=s.kPa/1000/(L.soft*.1*young*(s.wet?wetYoung:1));d[q+2]=s.wet?L.bundleWet:L.bundleDry;d[q+3]=s.deep===Infinity?0:s.deep;d[q+4]=s.kind==='night'?1:0;q+=strokeSize}
  }
 }
 /** Goes to a later day. */
 to(day){
  const c=this.clock,g=c.growth
  while(this.day<day){
   const from=this.day,end=min(day,from+chunk),need=ceil((g.at(end)+this.#s[at.farthest])/piece)+2-this.#s[at.from];if(need>this.#room)this.#fit(2*need,this.#goneRoom)
   const full=this.#with(x=>{
    this.#days(from,end)
    for(let done=0,r;(r=x.go(end,done));){
     if(r===2)return true
     if(r!==1)throw new Error('The loc has outgrown its pieces')
     c.to(this.day+1,k=>{x.last(k);this.#new.push(k)});for(const k of this.#new)this.#hole(k);this.#new.length=0;done=1
    }
    return false
   })
   if(full)this.#fit(this.#room,2*this.#goneRoom)
  }
  c.to(this.day);return this
 }
 /** The new growth is combed together, stretched and turned into the loc, today. */
 retwist(){this.#with(x=>x.retwist())}
 get day(){return this.#s[at.day]}
 get size(){return this.#s[at.size]}
 /** Hairs that came out, and their length together [mm]. */
 get lost(){return this.#s[at.lost]}
 get lostMm(){return this.#s[at.lostMm]}
 /** Place where piece i begins, tip side [mm]. */
 at(i){return (this.#s[at.from]+i)*piece}
 /** Hairs that came out of the skin and are still in the loc: hole, generation, places of tip and root end, speed; `old` = it stood on the head on day 0; `loose` = it has no hold yet. */
 get fallen(){const n=this.#s[at.fallen],m=this.#goneRoom,f=this.#f;return Array.from({length:n},(_,q)=>{const o={};fallen.forEach((name,i)=>{o[name]=f[i*m+q]});o.old=o.old>0;o.loose=o.loose>0;return o})}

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
