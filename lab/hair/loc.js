// One loc: the hairs of one section, what holds them to each other, and the body they make.
//
// A loc is a row of pieces. A piece holds the hair that grew while an average hair grew 2 mm, so it always holds the same
// hair. Pieces with a negative place hold the hair that stood on the head on day 0, by its distance from the skin.
// Every hair is one of the clock: it grows, stops, and comes out of the skin. Its root end is then loose inside the loc.
// New hairs bring loose tips. Loose ends wind round their neighbours when something moves the hair; windings slip open
// again unless others press on them. Everything else about a loc is counted from that.
import {Clock} from './clock.js'
import {thickness} from './fibre.js'
import {laws as usualLaws,stagesOf} from './laws.js'
import {Life,gate,nightShare} from './life.js'
import {exp} from './mathx.js'
import {bell,draw,purposes as P} from './random.js'
const {PI,abs,ceil,floor,max,min,sqrt}=Math

/** Growth of an average hair in one piece [mm]. */
export const piece=2
/** Stiffness of hair [MPa]: dry, and wet against dry. @source 04-FIB rows as used in strands/studies/hold.mjs */
const young=4000,wetYoung=.45
/** How each start lays the hair: order 0 = loose crowd, 1 = every hair beside the same neighbours; hair per mm of loc. @source assumption; interlocked and braided hair is stretched, a comb coil keeps the coil of the hair */
export const starts=[{name:'Comb coils',order:.95,contour:2.2},{name:'Two-strand twists',order:.9,contour:1.6},{name:'Braids',order:.95,contour:1.35},{name:'Palm rolled',order:.8,contour:1.8},{name:'Interlocked',order:.8,contour:1.3},{name:'Left alone',order:0,contour:2.4}]

export class Loc{
 #room=0;#from=0
 /**
  * @param {object} o
  * @param {number} o.seed - number of the head @param {number} [o.id] - number of the section @param {object} o.values - values of the person
  * @param {number} o.count - holes in the section @param {Int32Array} [o.who] - their numbers on the head @param {ArrayLike<number>} [o.wide] @param {ArrayLike<number>} [o.thin] - width and thickness of their hair [um]
  * @param {number[]} [o.normal] - direction out of the skin @param {Life} [o.life] - habits, shared by all locs of a head @param {object} [o.laws] - other free numbers @param {object[]} [o.touched] - hairs that were plucked or shocked
  */
 constructor({seed,id=0,values,count,who,wide,thin,area,normal=[0,0,1],life,laws={},touched=[],growth}){
  this.seed=seed;this.id=id;this.values=values;this.count=count;this.laws={...usualLaws,...laws};this.life=life??new Life({seed,values});this.night=nightShare(normal,values)
  this.who=who??Int32Array.from({length:count},(_,k)=>k);const w=k=>(wide?wide[k]:98)/1000,t=k=>(thin?thin[k]:58)/1000
  /** Section of the full hair of every hole [mm2]. */
  this.area=Float64Array.from({length:count},(_,k)=>PI/4*w(k)*t(k));let mean=0;for(const a of this.area)mean+=a/count;this.wide=2*sqrt(mean/PI)
  this.clock=new Clock({seed,values,count,who:this.who,area,thick:Float64Array.from(this.area,a=>sqrt(a/mean)),touched,growth})
  /** Hair of day 0 that is on the head: length of every hole [mm]. */
  this.first=Float64Array.from({length:count},(_,k)=>this.clock.phase(k)===4?0:min(values.startMm,this.clock.made(k)))
  this.#from=-ceil(max(...this.first)/piece);this.day=0;this.size=0
  const s=starts[values.start]??starts[0];this.start=s
  /** Per piece: hairs, hair [mm], volume [mm3]; loose tips and root ends that lie there, windings per tip and per root end; holds per mm of hair; order; packing; hair per mm of loc; luck. */
  for(const name of names)this[name]=new Float64Array(0)
  this.#reach(-1)
  for(let k=0;k<count;k++){const l=this.first[k];if(!(l>0))continue;const cut=this.clock.made(k)>l+1e-9;this.#lay(k,-l,0,1,1,m=>cut?1:thickness(values,l+m,0));this.tips[floor(-l/piece)-this.#from]++}
  /** Hairs that came out of the skin and are still in the loc, or left it: hole, generation, place of tip and root end [mm of average growth], speed, chance number, held. */
  this.fallen=[];this.lost=0;this.lostMm=0;this.out=new Uint8Array(count);this.gone=new Float64Array(count)
  this.luckOf=exp(this.laws.luckLoc*bell(seed,P.loc,id))
 }
 /** First place of piece i [mm of average growth]. */
 at(i){return (this.#from+i)*piece}
 /** Makes room and new pieces up to the place x. */
 #reach(x){
  const need=floor(x/piece)-this.#from+1;if(need<=this.size)return
  if(need>this.#room){this.#room=max(64,2*need);for(const name of names){const more=new Float64Array(this.#room);more.set(this[name]);this[name]=more}}
  const s=this.start,old=this.#from+this.size<0;void old
  for(let i=this.size;i<need;i++){
   const first=this.#from+i<0;this.order[i]=first?s.order:0;this.packing[i]=first?this.laws.packLoose+(this.laws.packCoil-this.laws.packLoose)*s.order:this.laws.packLoose;this.contour[i]=first?s.contour:1/this.values.coilRise
   this.luck[i]=exp(this.laws.luckPiece*bell(this.seed,P.place,this.id,this.#from+i)-this.laws.luckPiece**2/2)
  }
  this.size=need
 }
 /** Lays the hair of hole k from place a to place b into the pieces, `sign` -1 takes it out again. */
 #lay(k,a,b,speed,sign,thick){
  for(let x=a;x<b-1e-12;){const i=floor(x/piece+1e-12),end=min(b,(i+1)*piece),j=i-this.#from,l=(end-x)*speed,t=thick((x+end)/2);this.hairs[j]+=sign*(end-x)/piece;this.hair[j]+=sign*l;this.volume[j]+=sign*l*this.area[k]*t*t;x=end}
 }
 /** Goes on by one day. */
 next(){
  const day=this.day,c=this.clock,{growth}=c,a=growth.at(day),b=growth.at(day+1),full=1.2*this.values.newHairMm;this.#reach(b-1e-9);let sum=0,volume=0,whole=0
  // Hairs that come out of the skin today leave a loose root end in the loc; new hairs bring a tip.
  c.to(day+1,k=>{if(!this.out[k])this.#falls(k);this.#grow(k,a,b)})
  for(let k=0;k<this.count;k++){
   const from=c.born[k],to=c.stops[k]
   // Most hairs grow all day and are at full thickness: they are added up and laid down together.
   if(to>=day+1&&from<=day&&c.generation[k]>=0){const own=c.speed[k];if(c.generation[k]===0&&this.first[k]>0||own*(a-growth.at(from))>full){sum+=own;volume+=own*this.area[k];whole++;continue}}
   if(to>day&&from<day+1)this.#grow(k,a,b)
   if(c.generation[k]>=0){if(!this.out[k]&&c.falls[k]<=day+1)this.#falls(k);if(from>=day&&from<day+1){this.out[k]=c.falls[k]<=day+1?1:0;this.tips[floor(growth.at(from)/piece)-this.#from]++}}
  }
  for(let x=a;x<b-1e-12;){const i=floor(x/piece+1e-12),end=min(b,(i+1)*piece),j=i-this.#from;this.hairs[j]+=whole*(end-x)/piece;this.hair[j]+=sum*(end-x);this.volume[j]+=volume*(end-x);x=end}
  this.day=day+1;this.#tangle(this.life.day(day,this.night))
 }
 /** Hair that the present hair of hole k made today. */
 #grow(k,a,b){
  const c=this.clock,g=c.growth;if(c.generation[k]<0)return
  const born=g.at(c.born[k]),from=max(a,born),to=min(b,g.at(c.stops[k]));if(to<=from)return
  const own=c.speed[k],before=c.generation[k]===0&&this.first[k]>0
  this.#lay(k,from,to,own,1,x=>before?1:thickness(this.values,own*(x-born),0))
 }
 #falls(k){
  const c=this.clock,g=c.growth,gen=c.generation[k],old=gen===0&&this.first[k]>0&&c.born[k]<0,root=max(0,g.at(c.stops[k])),tip=old?-this.first[k]:max(0,g.at(c.born[k]))
  this.out[k]=1;this.fallen.push({k,gen,tip,root:c.stops[k]<=0?0:root,speed:c.speed[k],born:g.at(c.born[k]),old,chance:draw(this.seed,P.hold,this.who[k],gen),loose:true});this.roots[min(this.size-1,max(0,floor((c.stops[k]<=0?-1e-9:root-1e-9)/piece)-this.#from))]++
 }
 /** What the strokes of a day do. */
 #tangle({washed,retwisted,strokes}){
  const L=this.laws,n=this.size,{holds,order,packing,contour,luck,tips,roots,tipTurns,rootTurns,hair,hairs}=this,G=this.clock.growth.at(this.day),d=this.wide
  if(!scratch.length||scratch[0].length<n+8)for(let q=0;q<5;q++)scratch[q]=new Float64Array(2*n+16)
  const [force,near,gain,stir,mess]=scratch
  // 1. Strokes that reach each piece: how far it gives way decides how much of a stroke works on its hairs.
  let z=0
  for(let i=n-1;i>=0;i--){
   const long=hairs[i]>0?hair[i]/hairs[i]/contour[i]:0;z+=long/2;let sum=0
   for(const s of strokes){const give=s.kPa/1000/(L.soft*.1*young*(s.wet?wetYoung:1)*packing[i]**3),work=give*give/(give*give+L.squash*L.squash);sum+=s.rubs*gate(s.grip)*(work*(1-order[i])+(s.wet?L.bundleWet:L.bundleDry)*order[i])*(s.deep===Infinity?1:exp(-z/s.deep))}
   force[i]=sum*luck[i]*this.luckOf;z+=long/2
  }
  // 2. Means over about one coil turn; beyond the end of the loc there is nothing that supports.
  const reach=3;for(let i=0;i<n;i++){let s=0,m=0,w=0;for(let j=-reach;j<=reach;j++){const g=reach+1-abs(j);w+=g;if(i+j>=0&&i+j<n){s+=g*holds[i+j];m+=g*(1-order[i+j])}}near[i]=s/w;mess[i]=m/w;gain[i]=0}
  // 3. Loose ends wind round what they touch. A tip lies towards the root of its hair, a root end towards its tip.
  for(let i=0;i<n;i++){
   if(!(tips[i]>0||roots[i]>0)||!(force[i]>0))continue
   const free=1/(.5*near[i]+1/50),touch=packing[i]/d,open=1-order[i],part=1-exp(-L.wind*force[i]*open),most=L.windShare*touch*free,wide=max(1,min(12,Math.round(free/piece)))
   for(const [ends,turns,way] of [[tips,tipTurns,1],[roots,rootTurns,-1]]){
    if(!(ends[i]>0)||most<=turns[i])continue
    const made=(most-turns[i])*part;turns[i]+=made;const each=2*made*ends[i]/wide;for(let q=0;q<wide;q++){const j=min(n-1,max(0,i+way*q));gain[j]+=each}
   }
  }
  // 4. Holds: from loose ends, from loops; lone ones slip open.
  for(let i=0;i<n;i++){
   if(!(hair[i]>0))continue
   const f=force[i],open=1-order[i],most=L.windShare*packing[i]/d,loops=L.loops*(1-exp(-L.wind*f*open))*max(0,most-holds[i]),kept=exp(-L.loss*f*exp(-near[i]/L.support))
   holds[i]=(holds[i]+gain[i]/hair[i]+loops)*kept;tipTurns[i]*=kept;rootTurns[i]*=kept
   // 5. Order goes, faster beside places where it is gone already. 6. Packing and length follow the holds.
   order[i]*=exp(-L.stir*f*(mess[i]+.02));const h=holds[i]*holds[i]/(holds[i]*holds[i]+L.packHold*L.packHold),loose=L.packLoose+(L.packCoil-L.packLoose)*order[i]
   packing[i]+=(loose+(L.packLocked-loose)*h-packing[i])*(1-exp(-L.pack*f))
   const stiff=1/(1+(holds[i]/L.stiffen)**2),rest=1/this.values.coilRise
   if(washed)contour[i]+=(rest-contour[i])*L.shrink*stiff*(1-.8*order[i]*(this.start.contour<2?1:0))
   contour[i]+=(rest-contour[i])*(1-exp(-L.drawIn*f))*holds[i]/(holds[i]+L.stiffen)
  }
  void stir;void G
  if(retwisted)this.retwist()
  this.#drop()
 }
 /** The new growth is combed together, stretched and turned into the loc. What is locked already keeps its shape. */
 retwist(){for(let i=0;i<this.size;i++){if(this.at(i)<0&&this.day>400)continue;const open=1/(1+(this.holds[i]*stagesOf.halfLocked)**2);if(this.at(i)>=0){this.order[i]+=(.9-this.order[i])*open;this.contour[i]+=(1.3-this.contour[i])*open;this.packing[i]+=(this.laws.packCoil-this.packing[i])*open*(this.packing[i]<this.laws.packCoil?1:0)}}}
 /** Fallen hairs without a hold drop out when something moves the loc. A hair has none with the chance exp(-holds along it). */
 #drop(){
  for(let q=0;q<this.fallen.length;q++){
   const f=this.fallen[q];if(!f.loose)continue
   let sum=0;for(let i=max(0,floor(f.tip/piece)-this.#from);i<=min(this.size-1,floor(f.root/piece)-this.#from)&&sum<20;i++)sum+=this.holds[i]*piece
   if(f.chance>=exp(-sum)){f.loose=false;continue}
   f.age=(f.age??0)+1;if(f.age<14)continue
   this.lost++;const made=(f.old?this.first[f.k]:0)+f.speed*max(0,f.root-max(0,f.born));this.lostMm+=made;this.gone[f.k]+=made
   if(f.old)this.#lay(f.k,f.tip,0,1,-1,()=>1);if(f.root>0)this.#lay(f.k,max(0,f.born),f.root,f.speed,-1,x=>f.old?1:thickness(this.values,f.speed*(x-f.born),0))
   const i=min(this.size-1,max(0,floor((f.root<=0?-1e-9:f.root-1e-9)/piece)-this.#from)),j=max(0,floor(f.tip/piece)-this.#from);this.roots[i]=max(0,this.roots[i]-1);this.tips[j]=max(0,this.tips[j]-1)
   this.fallen[q]=this.fallen[this.fallen.length-1];this.fallen.pop();q--
  }
 }
 /** Goes to a later day. */
 to(day){while(this.day<day)this.next();return this}

 /** Body of every piece from the tip to the skin: length along the loc and width [mm], free length of a hair between two holds [mm]. */
 body(){
  const out=[];for(let i=0;i<this.size;i++){if(!(this.hairs[i]>.5))continue;const long=this.hair[i]/this.hairs[i]/this.contour[i],wide=sqrt(4*this.volume[i]/(PI*this.packing[i]*long));out.push({i,place:this.at(i),long,wide,free:1/max(1e-9,this.holds[i]),holds:this.holds[i],order:this.order[i],packing:this.packing[i],contour:this.contour[i],hairs:this.hairs[i]})}
  return out
 }
 /** Numbers of the loc, counted from its hairs. */
 counts(){
  const b=this.body(),length=b.reduce((s,p)=>s+p.long,0),volume=this.volume.subarray(0,this.size).reduce((s,x)=>s+x,0),c=this.clock;let standing=0,growing=0
  for(let k=0;k<this.count;k++)if(!this.out[k]&&c.generation[k]>=0&&c.born[k]<=this.day){standing++;if(this.day<c.stops[k])growing++}
  const share=test=>b.reduce((s,p)=>s+(test(p)?p.long:0),0)/length
  return {day:this.day,length,width:sqrt(4*b.reduce((s,p)=>s+p.wide*p.wide*PI/4*p.long,0)/PI/length),grams:1.3*volume/1000,hairs:standing+this.fallen.length,standing,growing,held:this.fallen.length,lost:this.lost,
   loose:share(p=>p.free>stagesOf.halfLocked),half:share(p=>p.free<=stagesOf.halfLocked&&p.free>stagesOf.locked),locked:share(p=>p.free<=stagesOf.locked)}
 }
}
const names=['hairs','hair','volume','tips','roots','tipTurns','rootTurns','holds','order','packing','contour','luck'],scratch=[]
