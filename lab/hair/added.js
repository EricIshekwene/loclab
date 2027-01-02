// Hair from outside in a loc: an extension, a thin place that is made stronger, or an end that came off and is put back.
//
// Such hair has no hole in this head, so it never grows and is never shed. It lies in the loc among the other hairs, each of its hairs with
// a name of its own, and from the first day on it is like any hair that came out: it winds round its neighbours, wears and breaks, and it
// drops out where nothing holds it. Whether a joint holds is a result: of the windings that the hook made, of how dense the hair lies there and how far both lie side by side.
//
// The hair comes as a loc without roots (`bundle`). Then both become one (`unite`): every piece of loc has the hair of both from then on, and its
// numbers are their mean. What is asked for and what came of it stands in `loc.worked`.
import {ends,fallen as ofFallen,holes as ofHoles,looks,more as M,outside,piece,pieces as ofPieces,settings,words} from './lists.js'
import {laidAs,starts} from './loc.js'
import {draw,purposes as P} from './random.js'
import {regroup,shutClock,shutHole} from './regroup.js'
import {cellsOf} from './roots.js'
const {PI,abs,ceil,floor,max,min,round,sqrt}=Math
const index=list=>Object.freeze(Object.fromEntries(list.map((name,i)=>[name,i]))),S=index(settings),F=index(ofFallen),Q=index(ofPieces)

/** Hair that is sold for locs. wide, thin = its cross-section [um], that of the loc's own hair when it is left out; curled = its coils against those of the loc's own hair; rough = its friction against that of clean hair; ripe = it is a loc already.
 * @source sizes of synthetic hair: a patent on fibres for artificial hair asks for 60 to 115 um on the long side and a thickness between all and a fifth of that; a course book for braiders says that modacrylic fibre (Kanekalon) has a high friction that holds braids in the natural hair, and that PVC fibre (Toyokalon) is slick and grips less. How much rougher and smoother, and the size of straight human hair: assumptions */
export const kinds=Object.freeze([{name:'Tightly curled human hair',curled:1,rough:1},{name:'Straight human hair',wide:75,thin:65,curled:0,rough:1},{name:'Synthetic hair with grip',wide:80,thin:50,curled:0,rough:1.3},{name:'Smooth synthetic hair',wide:80,thin:50,curled:0,rough:.7},{name:'A finished loc',curled:1,rough:1,ripe:true}])
/** How hair is worked in, and which of `starts` in loc.js lays it like that: crocheted, braided, or twisted round each other. Its number there, from `looks` on, tells the picture how the strands run (`style` of a piece, see shape.js). */
export const ways=Object.freeze([{name:'With a hook',start:9},{name:'Braided in',start:2},{name:'Wrapped round',start:1}])
/** A finished loc: hair per mm of loc above 1, as a share of its free coil, its order, and windings for each mm of hair; nobody sees any more how it was started. @source calculated: what locs of this engine have in their middle after two years */
const ripe={coil:.8,order:.02,perMm:.25,start:5}
/** Loc beside the skin that is left alone [mm]. @source "Leave at least a half-inch of hair unlocked", a page on loc extensions */
const leave=13
/** Shortest loc on which hair can be worked in [mm]. @source assumption: what fingers can hold */
const least=5
/** Hair per mm of straight hair that lies in its own shape. @source assumption: nearly straight */
const straight=1.02
/** The lower ends of added hair are not all at one height [mm]. @source assumption: cut by hand */
const uneven=12
/** Part of a loc whose width added hair gets when no other is asked for, as shares of its length from the tip on: where it is neither thin at its tip nor loose at its root. @source assumption */
const middle=[.4,.8]
/** Share of the added hair that lies beside the very end of a loc in any case, and less and less further up, also where the loc is already as thick as it should be: without it nothing would hold. @source assumption: a joint may be seen as a slightly thicker place */
const joint=.5
/** A thin place is looked for in stretches of twice this length [mm]; it counts as one when it has less than this share of the width beside it. How far the hair of a repair goes on beyond it on either side [mm]. @source assumption */
const look=5,waist=.9,grasp=[10,20]

/** Mean width of a loc between two places [mm]. @equation of a round loc with the same volume */
export function wideBetween(l,a,b){let sum=0,long=0;for(const p of l.body())if(p.place+piece>a&&p.place<b){sum+=p.wide*p.wide*p.long;long+=p.long}return long?sqrt(sum/long):0}
/** First number for the hair that one act brings into one loc. The next ones follow it. */
const firstName=(l,e)=>outside+32768*floor(1e5*draw(l.seed,P.added,l.id>>>0,e.id??0,l.day))
const noHoles=({width,depth,...plan})=>({...plan,width,depth,x:new Float64Array(0),y:new Float64Array(0),stretch:[new Float64Array(0),new Float64Array(0)],cells:cellsOf([],[],width,depth)})

/** Hairs from outside as a loc without roots, in the axis of the places of another loc.
 * @param {object} l - that loc @param {object} hair - one of `kinds` @param {number[][][]} lines - for every row its hairs, one behind the other: [place of the tip, place of the other end] @param {number} first - number of the first row
 * @param {(x:number)=>object} at - numbers of the piece that begins at the place x: contour, order, packing, and what else is not 0 (names as in lists.js) */
function bundle(l,hair,lines,first,at){
 const n=lines.length,hairs=lines.reduce((s,a)=>s+a.length,0),low=lines.reduce((m,a)=>a.reduce((m,[tip])=>min(m,tip),m),Infinity),high=lines.reduce((m,a)=>a.reduce((m,[,root])=>max(m,root),m),-Infinity),from=floor(low/piece)-1,size=ceil(high/piece)+1-from,goneRoom=hairs+64,{plan}=l,mine=l.hairOf(0),wide=hair.wide??mine[0],thin=hair.thin??mine[1]
 const own=[l.state.own[0].slice(),new Float64Array(ofHoles.length*n),new Float64Array(ofPieces.length*size),new Float64Array(ofFallen.length*goneRoom),new Float64Array(ends*(n+goneRoom)),new Uint32Array(0)],who=Float64Array.from({length:n},(_,j)=>first+j),u=(j,i)=>draw(l.seed,P.added,who[j],i)
 for(const [name,x] of [['size',size],['from',from],['fallen',hairs],['lost',0],['lostMm',0],['cutMm',0]])own[0][S[name]]=x
 for(const name of ['combed','wornOff','torn','tears','slid','broke','damp','dampSince','one','tension','tensionAt','openAt','openSlid','openBroke','openLeft'])own[0][M[name]]=0
 const x=Float64Array.from(who,(_,j)=>(u(j,0)-.5)*plan.width),y=Float64Array.from(who,(_,j)=>(u(j,1)-.5)*plan.depth),rows={...shutHole,area:PI/4*wide*thin/1e6,straight:1-hair.curled,named:j=>who[j],across:j=>x[j],along:j=>y[j]}
 ofHoles.forEach((name,i)=>{const x=rows[name]??0;for(let j=0;j<n;j++)own[1][i*n+j]=typeof x==='function'?x(j):x})
 for(let i=0;i<size;i++){const place=(from+i)*piece,p={sound:1,soundIn:1,dark:1,curled:1,rough:hair.rough,luck:l.luckAt(place),...at(place)};ofPieces.forEach((name,q)=>{own[2][q*size+i]=p[name]??0})}
 let q=0;lines.forEach((list,j)=>list.forEach(([tip,root],gen)=>{const h={k:j,gen,tip,root,speed:1,old:1};ofFallen.forEach((name,i)=>{own[3][i*goneRoom+q]=h[name]??0});q++}))
 const guests={count:n,who,x,y,wide:new Float32Array(n).fill(wide),thin:new Float32Array(n).fill(thin),mm:new Float64Array(n),from:new Float64Array(n).fill(-1)}
 return l.another({care:[],count:0,who:new Float64Array(0),wide:[],thin:[],run:[],area:[],thick:[],time:[],long:[],plot:noHoles(plan),state:{room:size,goneRoom,own,clock:shutClock(l.day,n),beads:[],guests}}).relay()
}
/** Two locs become one on the same piece of scalp. @param {object} l - the loc that stands there; it is changed @param {object} other - hair without roots, as a loc; the holes that it knows stay with the loc that stands @param {number} first - its rows are called by the numbers from here on */
function unite(l,other,first){
 const {width,depth,ids}=l.plan,box=[0,0,width,depth],near=ids.map(id=>({id,box})),part=loc=>({loc,box,near,body:true})
 l.become({...regroup({given:l.given,box,near,parents:[part(l),{...part(other),names:k=>first+k}],takes:(h,p)=>!p.names||h>=p.n,same:true}).state,off:l.off,worked:l.worked})
}
/** What came of an act: hairs that it brought, how far they lie beside the loc [mm], width of what was added or of the place now [mm]; `why` = the reason why nothing was done. */
const note=(l,e,o)=>{l.worked=[...l.worked,{id:e.id??0,day:l.day,kind:e.kind,hairs:0,overlapMm:0,wideMm:0,why:null,...o}]}
/** Places between which a loc can be worked on, and its length there; null when it is too short. */
function reach(l){const all=l.tipTo(l.skin),long=all-leave;return long<least?null:long}
const tooShort=l=>`The loc is ${round(l.tipTo(l.skin))} mm long. Hair can be worked in from ${leave+least} mm on, because ${leave} mm beside the skin are left alone.`

/** Hair from outside makes a loc longer. @param {object} l - the loc, with its lists at home @param {{id?:number,mm:number,hair:number,how:number,overlapMm:number,wideMm:number,hairMm:number}} e - see `addhair` in events.js */
export function lengthen(l,e){
 const long=reach(l);if(long===null){note(l,e,{why:tooShort(l)});return}
 const hair=kinds[e.hair],way=starts[ways[e.how].start],own=max(straight,1+((l.values.coilRise<1?1/l.values.coilRise:straight)-1)*hair.curled),L=l.laws
 const made=hair.ripe?{order:ripe.order,contour:1+(own-1)*ripe.coil,perMm:ripe.perMm,style:looks+ripe.start}:{order:way.order,contour:laidAs(way,own),perMm:way.perMm??0,twisted:way.pulled,style:looks+ways[e.how].start}
 const over=min(e.overlapMm,long),top=l.placeFromTip(over),end=l.placeFromTip(0),wanted=e.wideMm||wideBetween(l,l.placeFromTip(middle[0]*long),l.placeFromTip(middle[1]*long)),first=firstName(l,e),area=PI/4*(hair.wide??l.hairOf(0)[0])*(hair.thin??l.hairOf(0)[1])/1e6
 // As dense as the hook or the twist will lay it, see `hooks` in loc.js. So many hairs side by side are as wide as that.
 const puff=L.packLoose+(L.packCoil-L.packLoose)*made.order,h=2*made.perMm,dense=puff+max(0,L.packLocked-puff)*h*h/(h*h+L.packHold*L.packHold),full=PI/4*wanted*wanted*dense,lines=max(4,round(full/(area*made.contour)))
 // Beside the loc there is as much of it as the loc is thinner there, and in any case so much that it can be held. Each hair goes up as far as it is needed.
 const there=l.body().filter(p=>p.place+piece>end&&p.place<top).map(p=>({x:p.place,c:p.contour,hair:PI/4*p.wide*p.wide*p.packing})).reverse();let most=0,grows=0
 for(const p of there){p.n=most=max(most,min(lines,max(full-p.hair,joint*full*(top-p.x)/(top-end))/(area*made.contour)));const hair=p.hair/p.c,added=p.n*area;grows+=piece*((hair+added)/(p.hair+added*made.contour)-1/p.c)}
 // Where both lie side by side a piece of loc has the mean of their lengths, so the loc gets a little longer there already. The rest is added below its end.
 const low=end-max(e.mm/4,e.mm-grows)*made.contour,at=()=>({order:made.order,contour:made.contour,packing:puff,ownCoil:own,style:made.style,...(made.twisted&&{added:made.order,steady:way.steady,opens:way.opens})})
 const lineOf=j=>{
  const u=i=>draw(l.seed,P.added,first+j,i),list=[],bottom=low+min(uneven,e.mm/3)*made.contour*u(3),high=there.find(p=>p.n>=j+.5);let x=(high?min(top,high.x+piece):end)-piece*u(2),mm=e.hairMm*(.3+.7*u(4))
  for(let i=5;x>bottom+1e-6;i++){const to=x-mm-bottom<shortest?bottom:x-mm;list.push([to,x]);x=to;mm=e.hairMm*(.7+.6*u(i))}return list
 }
 const b=bundle(l,hair,Array.from({length:lines},(_,j)=>lineOf(j)),first,at);if(made.perMm)b.hooks(0,low,end,e.id??0,{perMm:made.perMm})
 const hairs=b.fallenCount,wideMm=wideBetween(b,low+.15*(end-low),low+.85*(end-low));unite(l,b,first);l.set('drawnIn',-Infinity);if(way.perMm)l.hooks(0,end,top,e.id??0,{perMm:way.perMm});note(l,e,{hairs,overlapMm:over,wideMm})
}
/** No added hair is shorter than that [mm]. @source assumption: shorter ends fall out of the hand */
const shortest=20

/** A thin place is made stronger, or the end that came off last is put back. @param {object} l - the loc, with its lists at home @param {{id?:number,what:number,atMm:number,mm:number,hair:number,how:number,overlapMm:number}} e - see `repair` in events.js */
export function mend(l,e){
 const long=reach(l);if(long===null){note(l,e,{why:tooShort(l)});return}
 if(e.what===1)putBack(l,e,long);else strengthen(l,e,long)
}
function strengthen(l,e,long){
 const from=(a,b)=>wideBetween(l,l.placeFromTip(max(0,a)),l.placeFromTip(min(long,b)));let mid=e.atMm
 if(!mid){
  // The waist of the loc: where it is thinnest against what is thicker on both sides of it. Its tip and a loose root are no waist.
  const seen=[];for(let z=look;z<=long-look;z+=look/2)seen.push({z,w:from(z-look,z+look)});let high=0,least=waist;for(const p of seen)p.high=high=max(high,p.w);high=0
  for(const p of seen.reverse()){high=max(high,p.w);const r=p.w/min(p.high,high);if(r<least){least=r;mid=p.z}}
  if(!mid){note(l,e,{why:'No part of this loc is thinner than what lies on both sides of it.'});return}
 }
 if(mid>long){note(l,e,{why:`The loc can be worked on up to ${round(long)} mm from its end. ${round(mid)} mm lies too near to the skin.`});return}
 const a=max(0,mid-e.mm/2),b=min(long,mid+e.mm/2),sides=[a>5?from(a-15,a):0,b<long-5?from(b,b+15):0].filter(w=>w>0),wanted=sides.length?sides.reduce((s,w)=>s+w)/sides.length:0
 const hair=kinds[e.hair],way=starts[ways[e.how].start],wide=hair.wide??l.hairOf(0)[0],thin=hair.thin??l.hairOf(0)[1],area=PI/4*wide*thin/1e6,first=firstName(l,e),[low,high]=[a,b].map(z=>l.placeFromTip(z)),top=l.placeFromTip(long),end=l.placeFromTip(0)
 // So many more hairs fill every piece up to the width beside the thin place. Hair number j goes as far as more than j are missing, and holds on a bit beyond that on both sides.
 const missing=l.body().filter(p=>p.place+piece>low&&p.place<high).map(p=>({x:p.place,n:PI/4*(wanted*wanted-p.wide*p.wide)*p.packing/(area*p.contour)})),most=round(missing.reduce((m,p)=>max(m,p.n),0))
 if(most<1){note(l,e,{why:'The loc is not thinner there than beside it.'});return}
 const lines=Array.from({length:most},(_,j)=>{const need=missing.filter(p=>p.n>=j+.5),u=i=>draw(l.seed,P.added,first+j,i),more=i=>(grasp[0]+(grasp[1]-grasp[0])*u(i))*l.contour[l.pieceAt(need[0].x)],xs=need.map(p=>p.x);return [[max(end,min(...xs)-more(2)),min(top,max(...xs)+piece+more(3))]]})
 const at=x=>{const i=l.pieceAt(x),there=l.hairs[i]>.5,c=there?l.contour[i]:max(1,l.contour[l.end]);return {order:way.order,contour:c,packing:there?l.packing[i]:l.laws.packLoose,ownCoil:there?l.ownCoil[i]:c,style:looks+ways[e.how].start,...(way.pulled&&{added:way.order,steady:way.steady,opens:way.opens})}}
 const lowest=lines.reduce((m,[[tip]])=>min(m,tip),Infinity),highest=lines.reduce((m,[[,root]])=>max(m,root),-Infinity);unite(l,bundle(l,hair,lines,first,at),first);if(way.perMm)l.hooks(0,lowest,highest,e.id??0,{perMm:way.perMm})
 note(l,e,{hairs:most,overlapMm:b-a,wideMm:wideBetween(l,low,high),atMm:mid})
}
/** The end that came off last lies beside the new end of the loc again and is worked in. It is moved towards the skin by whole pieces, so that both lie side by side over the overlap: at most half of the end, or nothing would be won. */
function putBack(l,e,long){
 const end=l.lastEnd;if(!end?.fallenCount){note(l,e,{why:'No end of this loc came off that could be put back.'});return}
 const {off}=l,over=min(e.overlapMm,long,end.tipTo(off.at)/2),top=l.placeFromTip(over),low=l.placeFromTip(0),shift=piece*round((top-off.at)/piece),first=firstName(l,e),way=starts[ways[e.how].start],state=end.copy(),n=end.fallenCount,g=state.goneRoom,[now,,ofPiece,gone,,tangles]=state.own
 now[S.from]+=shift/piece;for(const name of ['combed','wornOff','torn','tears','slid','broke'])now[M[name]]=0 // the loc has counted them already
 for(let q=0;q<n;q++)for(const name of ['tip','root','born'])gone[F[name]*g+q]+=shift
 const places=new Float32Array(tangles.buffer,tangles.byteOffset,tangles.length);for(let i=3;i<tangles.length;i+=words)places[i]+=shift
 // What hung on the part that stayed is not on this end. A braid or a twist winds this end round the other one over the overlap.
 const set=(name,i,x)=>{ofPiece[Q[name]*state.room+i]=x};for(let i=0;i<end.size;i++){if(end.at(i)+1>off.at)set('hung',i,0);if(way.pulled&&end.at(i)+shift+1>low)for(const [name,x] of [['order',way.order],['added',way.order],['steady',way.steady],['opens',way.opens],['style',looks+ways[e.how].start]])set(name,i,x)}
 state.beads=state.beads.filter(([,x])=>x<off.at).map(([id,x])=>[id,x+shift]);unite(l,end.become(state),first);l.set('drawnIn',-Infinity);if(way.perMm)l.hooks(0,low,top,e.id??0,{perMm:way.perMm});l.off=null
 note(l,e,{hairs:n,overlapMm:over,wideMm:wideBetween(l,low,top)})
}
