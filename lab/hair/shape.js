// The hairs of one loc as lines in space: the picture of what loc.js knows.
//
// Nothing is decided here. Which hairs a piece of loc holds, how long it is, how wide, how dense and how orderly comes from
// loc.js. How coiled hairs lie beside each other comes from blocks that were solved hair by hair (inside.js). This file puts
// both together. Every hole of the section keeps one place in the cross section of the loc for ever. Seen from the skin, its
// hair first spans the way to the place where the loc begins to hold it (new growth), then runs through that place of the
// cross section, and moves about it by the solved ways.
//
// Places inside the loc are first counted along a straight one: x y across, z from the skin on. `way` (way.js) then lays them
// along the real, bent loc. Hair between its hole and the loc is made in its real place, so that it has its real length.
import {beadsOn} from './beads.js'
import {bendingAt,gramsAt,hairGrams} from './bending.js'
import {coil,curl,line} from './fibre.js'
import {between} from './inside.js'
import {looks} from './lists.js'
import {aboveOf,mmBetween,piece,starts} from './loc.js'
import {gripsOf,joined,tools} from './roots.js'
import {draw,purposes as P} from './random.js'
import {angle as angleOf,cos,exp,log,rise,sin} from './mathx.js'
import {usual} from './variables.js'
import {upright} from './way.js'
const {PI,abs,ceil,floor,hypot,max,min,round,sqrt}=Math

/** Loc on which one window of a solved block is used before the next one takes over, and the way on which they change over [mm of hair]. The windows are turned and moved at random, so no pattern comes back. */
const windowMm=45,change=6
/** Part of the space that is hair: up to the first a hair lies in its own free coil, from the second on as in the solved blocks. @source assumption; the loosest step of a block is about as dense as the first */
const freely=.004,densely=.015
/** Longest stretch of hair over which the length of a hair is made right at once [mm]. A coil is shorter than that; straight hair has no turns, only bends. @source assumption */
const longestTurn=12
/** Hair from its hole on in which its points are spread evenly over its line [mm]: about one turn of a coil. */
const rootZone=6
/** New growth is a free span between its hole and the loc until its neighbours hold it this often: one hold is a hinge, two keep a stretch of hair in place. @source assumption */
const placed2=2
/** Hair that no hand has gathered is drawn together only slowly, because its holes stay where they are: a pelt leans in by at most this many mm per mm of height. @source assumption: then the hair at the edge runs at 45 degrees and its coils are stretched 1.4 times; in photos roots without care are a wide soft cone under a firm loc (research/PICTURES.md, new growth 21) */
const lean=1
/** Hair that nobody has gathered keeps its place above its own hole as long as it lies as loose as loose hair does. Tangles draw it together: from `own` of its loose width down it leaves that place, at `drawn` all of it has gone to the loc.
 * Hair that is hardly longer than its way to the middle of the section can't get there: below `short` of these ways it stays in its place, from `long` of them on it goes wherever its loc takes it. @source assumption */
const gathers={drawn:.6,own:.95,short:1,long:3}
/** Where two locs have grown together their hair stays one sheet, but each loc shows in it as a ridge, further out more: so much of the way to the loc its hair has gone at the end of the sheet. @source assumption, read off photos of heads that nobody separated (joined roots 02 and 12) */
const ridge=.25
/** The free edge of such a sheet is no straight line: it is round, because the hair far from its loc leaves first, and ragged, because hair leaves it in tufts.
 * `round` = share of its height that the hair farthest from the loc ends lower, `ragged` = the same for the lowest tuft, `tuft` = size of the tufts [mm]. @source assumption, read off the same photos: tufts of two or three mm stand out of the edge, the parts between the ridges lie lower */
const edge={round:.3,ragged:.4,tuft:2.5}
/** A loose root end that is wound round hairs of a neighbour goes round there with this rise: loc per mm of hair. @source assumption: turn beside turn, a bit open */
const windRise=.15
/** Hair on which a coil slows down and turns the other way [mm]: half a turn. @source assumption: a change of hand between two coils that stay on one line */
const turnRound=3
/** Hair without a curl of its own, straight or straightened, still lies in waves between the others: so many times as tightly bent as the curled hair of this head. Where it is free it is nearly straight. Both are assumptions. */
const waves=.2,straightest=.03
/** Loose hair curls in tufts: hairs that stand close together lie in each other's coils, turn the same way round and at the same height, and lean to the middle of their tuft.
 * `mm` = size of a tuft, `apart` = how far the hairs of one tuft differ in the turn of their coil [turns], `same` = share of them that turns round the same way, `lean` = how far they have gone to the middle of the tuft half way to the loc
 * @source assumption, read off photos of comb coils of 3 to 28 days and of roots that nobody touched for two weeks: the hair under the coils is a pad of small C and S curls of about 2 mm, many hairs in each (research/PICTURES.md, starting methods 01, new growth 14, 15, 20 and 26) */
const tufts={mm:2.2,apart:.12,same:.85,lean:.55}
/** Loose hair under a loc that was turned was combed and turned with it: it lies round the foot of the loc like water round a drain, and as long as the loc is tidy it keeps the stretch of the comb. Once the loc has opened in the wash the hair goes back into its own coil and the swirl is gone.
 * `calm` = hair per mm of way of such combed hair, `most` = how far it goes round at most [rad]. How far it goes follows from how much hair there is between the skin and the loc, see `swirlOf`.
 * @source assumption, read off photos of comb coils of 3 to 20 days: the hair of every square lies round the coil in one direction (PICTURES, new growth 06 and 14) */
const swirls={calm:1.15,most:4}
/** How strands lie in a start or a retwist: number of strands that wind round each other (0 = loose hair), how far from the middle they run and how thick they are [share of the half width of the loc].
 * Strands that touch each other round the middle: m strands of half width s run at s/sin(pi/m), and that plus s is the half width of the loc. `cross` = a braid, whose strands swap sides.
 * `turned` = one single bundle that a comb, a finger or two palms turn about its own middle line: every hair keeps its side of the bundle and goes round with it.
 * @source geometry; that an interlocked root looks like two crossing strands is an assumption
 */
/** So much wider than high a strand gets at most where it lies on the others. An assumption. */
const fills=1.4
const rope=m=>{const s=1/(1+1/sin(PI/m));return {strands:m,out:1-s,thick:s}}
const loose={strands:0,out:0,thick:1},bundle={strands:1,out:0,thick:1,turned:true},windings=[bundle,rope(2),{strands:3,out:.6,thick:.4,cross:true},bundle,rope(2),loose,bundle,bundle,loose,loose]
/** The same for hair that was twisted later, by the way it was done: palms, comb, interlocking, fingers (`retwists` in loc.js). */
const retwisted=[bundle,bundle,rope(2),bundle]
/** A turned bundle. `ridges` = [how many on the way round, height as a share of the half width]: hair lies in flat tufts, and where two of them meet there is a groove. `waves` = share of the length of a hair at the surface that is left for its small waves.
 * `wander` = how far a hair moves to each side in the cut, as a share of the half width, and over how much hair [mm]: in yarns every fibre does that.
 *  A hair at the surface needs nearly all its length to go round and keeps small waves. One further in has hair left over: it lies in its own coil there, as high as that length needs, but not out of the bundle (`own1` in `inBody`).
 * @source the ridges are read off photos of comb coils of 20 and 35 days: a line every .22 to .3 widths along the coil, and hairs that run at 60 to 65 degrees against its middle line (research/PICTURES.md, new growth 14 and 17, starting methods 04). With seven tufts and the length that a comb coil takes that gives .24 widths and 61 degrees.
 *  That fibres move in and out: Hearle, Gupta and Merchant 1965, Migration of fibers in yarns; how far they do in hair is an assumption */
const turnedBy={ridges:[[7,.045],[4,.035],[11,.025]],waves:.03,wander:.5,wanderMm:13,room:1.1}
/** Loose ends. A hair lies free up to its first tangle, or up to the first place where the hairs around it hold it: those of a twist by their grip, others by chance, `holds` of them on every mm. At most `most` mm of it are seen. Where many hairs of a piece end within that stretch they curl out of the loc, and it is less dense there: `open` of its density is gone when all of them do. A twist holds only against something, so a coil opens at its free end, over `opens` of its width.
 * A free end longer than `shows` mm stands off from the loc when it lies near the surface. A hair that reaches further than the loc and is held out there turns round within `turns` mm of hair and lies in the loc again: together these hairs make the blunt end of a loc.
 * @source the free stretch of every hair follows from its own tangles (loc.js), in a twist from the grip that a coil has on its hairs (`twistHolds`, laws.js). Photos of comb coils show ends as wide as the coil and fluffy (research/PICTURES.md, new growth 14, starting methods 02 and 04). How much they open, what shows, how steeply an end leaves the loc (`off`: most of them hardly) and how tightly a hair turns round are assumptions.
 *  A coil springs out of the loc where nothing holds it. An end without a coil goes on in the direction of its strand, and its neighbours push it aside a little (`straight`, an assumption too): it can't stand off like a bristle, and 10 mm of hair are too stiff to hang down */
const ends={most:10,holds:.1,open:.65,opens:1.2,shows:1.5,turns:3,off:2.5,straight:.5}
/** Share of the room in a cuff that the drawn hair fills, and how fast it runs out of it again on both sides [mm for each mm along the loc]. @source assumptions, looks only */
const snug=.96,runsOut=1.2

/** Honeycomb places round the middle, nearest first: row, column, y, z, distance, in units of the distance of neighbours. */
export function places(count){
 const n=ceil(sqrt(count))+2,all=[];for(let r=-n;r<=n;r++)for(let c=-n;c<=n;c++){const y=c+(r&1)/2,z=r*sqrt(3)/2;all.push([r,c,y,z,hypot(y,z)])}
 return all.sort((a,b)=>a[4]-b[4]||a[0]-b[0]||a[1]-b[1]).slice(0,count)
}
/** The honeycomb places right outside those of `count` hairs, about one round. */
const outside=count=>places(count+ceil(8*sqrt(count))).slice(count)
/** Gives every hole the place in the cross section that lies on its side: holes and places are cut into the same strips and paired in order. @param {ArrayLike<number>} at - x y of every hole [mm] */
export function placed(at,count){
 const own=places(count),rows=max(1,round(sqrt(count))),byX=Array.from({length:count},(_,k)=>k).sort((a,b)=>at[2*a]-at[2*b]||a-b),mine=own.map((_,k)=>k).sort((a,b)=>own[a][2]-own[b][2]||a-b),out=new Array(count),each=ceil(count/rows)
 for(let r=0;r<rows;r++){
  const h=byX.slice(r*each,(r+1)*each).sort((a,b)=>at[2*a+1]-at[2*b+1]||a-b),p=mine.slice(r*each,(r+1)*each).sort((a,b)=>own[a][3]-own[b][3]||a-b)
  h.forEach((k,i)=>{out[k]=own[p[i]]})
 }
 return out
}
/** The same for all rows of a loc, and how far out the places of its own holes reach. Hair that has no hole in this section (added hair, or what was left here of another loc) gets a honeycomb of its own over the same cross section, so no hair of the loc has to move when it comes.
 * Each place has: row and column, place across in units of the distance of neighbours, distance from the middle; for the hair without a hole also its place in its own honeycomb, which decides which solved hair it follows. That one begins elsewhere, so that two hairs in one spot do not run side by side.
 * @limits where both kinds lie side by side they do not keep out of each other's way: lines can cut through each other there */
function sitesOf(at,holes,count){
 const site=placed(at,holes),reach=list=>list.reduce((m,p)=>max(m,p[4]),0)+.5,outer=reach(site)
 if(count>holes){const more=placed(at.slice(2*holes),count-holes),f=outer/reach(more);for(const [r,c,y,z,far] of more)site.push([r,c,y*f,z*f,far*f,y+beyond[0],z+beyond[1]])}
 return {site,outer}
}
/** The plan of a section as x y of every row. */
export const spotsOf=({x,y})=>{const at=new Float64Array(2*x.length);for(let k=0;k<x.length;k++){at[2*k]=x[k];at[2*k+1]=y[k]}return at}
/** Half of a solved block further on, which has 16 places in each of 14 rows (inside.js). */
const beyond=[8,6*sqrt(3)/2]
/** Way of every hair over the scalp until it stands beside its loc [mm]. @param {ArrayLike<number>} at - x y of every hole against the middle of the section [mm] @param {number} loc - half width of the loc [mm] @param {number} pulled - 1: gathered flat on the scalp at every retwist, 0: never gathered */
export const runs=(at,count,loc,pulled)=>Float64Array.from({length:count},(_,k)=>pulled*max(0,hypot(at[2*k],at[2*k+1])-loc))

/** Way of a hair from its hole to the loc when it goes round the loc by `turn` on the way, most of it close to the loc: angle = turn q^2 at the share q of the way [mm]. @param {number} far - from the hole to the middle line @param {number} near - from the middle line to where the loc takes it @param {number} high - how high that is */
const wayRound=(far,near,high,turn)=>{let s=0;for(let i=0;i<5;i++){const q=.1+.2*i,r=far+(near-far)*q;s+=hypot(near-far,high,2*turn*q*r)}return s/5}
/** How far the loose hair goes round the foot of the loc [rad]. @param {object} o - far, near, high as in `wayRound` for the average hair, long = how long its way is when nothing pulls or presses it [mm] */
const swirlOf=({far,near,high,long})=>{let a=0,b=swirls.most;if(wayRound(far,near,high,b)<=long)return b;if(wayRound(far,near,high,0)>=long)return 0;for(let i=0;i<14;i++){const m=(a+b)/2;if(wayRound(far,near,high,m)<long)a=m;else b=m}return a}

/** The loc of today, ready to be asked for its hairs.
 * @param {import('./loc.js').Loc} loc @param {object} o
 * @param {ArrayLike<number>} o.at - x y of every hole against the middle of the section, on the flat skin [mm]; behind them the same for every row of hair without a hole here
 * @returns {object} for `hairsOf`, `guideOf` and `outline`, among it
 *  fresh = loose hair next to the skin that no hand has laid and no other hair holds yet [mm of hair]
 *  gathered = place down to which a hand laid the hair last: with the last retwist or the start, -Infinity when none ever did; since = hair from the skin to there, for an average hair
 *  takes, height = place from which on the hair belongs to the loc, and how high over the skin that is [mm]. Between it and its hole a hair spans freely
 *  pelt = how much of the ungathered hair stands above its own hole instead of leaning over to the loc, 0 to 1: none while it is a free span, all of it once its neighbours hold it in place, or when no hand ever gathered it
 *  phase, turns = how far the strands, and the felt that they became, have gone round the loc, seen from the skin, at every border [rad]. A twist that felts goes round less and less, and its hairs keep the side on which the twist left them. The strands of a braid swap sides, so its felt does not turn
 *  wide, rolled = width that the loc has with its pelt, and the one that it has when all hair is drawn in [mm]; joined = the locs that it has grown together with and how far from the skin [id, mm]; one = the locs that somebody has combined with it, and from where to where they are one body [id, mm, mm]; mat = where it comes out of the mat with them [mm over the skin], 0 without one
 */
export function shapeOf(loc,{at}){
 const n=loc.size,skin=loc.skin,begun=windings[loc.values.start]??loose,usual=retwisted[loc.values.retwistBy]??retwisted[0],{site,outer}=sitesOf(spotsOf(loc.plot),loc.holes,loc.count),strands=new Map(),inside=w=>{let own=strands.get(w);if(!own)strands.set(w,own=strandsOf(w,at,loc.holes,loc.count));return own}
 const ridges=turnedBy.ridges.map(([m,high],j)=>[m,high,2*PI*draw(loc.seed,P.place,loc.id,j,41)]),ridge=Float64Array.from(site,p=>ridgeAt(ridges,angleOf(p[2],p[3])))
 const first0=-aboveOf(starts[loc.values.start]??starts[0],loc.values),styles=Array.from({length:n},(_,i)=>{const x=loc.style[i];return x>=looks?windings[x-looks]??loose:x>0?retwisted[x-1]:loc.at(i)<first0-piece/2?begun:usual}),styleAt=i=>styles[i]
 // Numbers at the borders of the pieces, evened out over about one half width of the loc, because hair cannot follow a sudden change.
 const raw=[loc.packing,loc.order,loc.contour],mean=raw.map(()=>new Float64Array(n)),reach=2
 for(let i=0;i<n;i++)for(let q=0;q<3;q++){let s=0,w=0;for(let j=max(0,i-reach);j<=min(n-1,i+reach);j++){if(!(loc.hairs[j]>.5))continue;const g=reach+1-abs(i-j);s+=g*raw[q][j];w+=g}mean[q][i]=w?s/w:raw[q][i]}
 const [pack,ord,cont]=mean,volume=loc.volume,wide=new Float64Array(n),hairs=loc.hairs,stay=x=>{const a=floor(x),h=i=>i<0?0:hairs[i];return h(a)+(x-a)*(h(a+1)-h(a))}
 for(let i=0,far=0;i<n;i++)if(hairs[i]>.5){
  const over=min(1,max(0,1-stay(i-min(ends.most,1/(loc.holds[i]+loc.laws.twistHolds*ord[i]+1e-9))/piece)/hairs[i])),long=i<loc.end?0:piece/cont[i];pack[i]*=1-ends.open*over
  wide[i]=sqrt(4*volume[i]/(PI*pack[i]*piece/cont[i]));ord[i]*=rise(far+long/2,0,ends.opens*wide[i]);far+=long
 }
 // Where the loc begins to hold its hairs, seen from the skin: free length under 10 mm, or laid in order by hand.
 const top=min(n-1,floor(skin/piece)-floor(loc.at(0)/piece));let held=top;while(held>0&&loc.holds[held]<.1&&ord[held]<.5)held--
 const fresh=skin-min(skin,loc.at(held)+(held===top?0:piece))
 // Where the loc takes its hairs over: where a hand gathered them last, or nearer to the skin, where they hold each other.
 const {gathered}=loc,alone=gathered===-Infinity,since=skin-gathered
 let takes=max(gathered,loc.at(loc.end)),holds=0;for(let i=top;i>=0&&loc.at(i)+piece>gathered;i--){const more=loc.holds[i]*(min(skin,loc.at(i)+piece)-max(gathered,loc.at(i)));if(holds<placed2&&holds+more>=placed2)takes=max(takes,min(skin,loc.at(i)+piece-(placed2-holds)/loc.holds[i]));holds+=more}
 const pelt=alone?1:rise(holds,placed2,2*placed2);held=max(loc.end,min(top,ceil(takes/piece-1e-9)-1-floor(loc.at(0)/piece)))
 let above=0;if(hairs.some(m=>m>.5))for(let x=takes;x<skin-1e-9;){const i=min(n-1,floor(x/piece+1e-9)-floor(loc.at(0)/piece)),end=min(skin,loc.at(i)+piece);above+=(end-x)/cont[i];x=end}
 const base=max(wide[held]/2,.5),height=alone?max(above,.05):max(above,.35*base)
 // The loc ends where only a few hairs go on. What is longer than that stands alone and has the free shape of a single hair.
 const last=min(held,loc.end)
 // Way from the skin to every border, and the turning of the strands that the start laid.
 const s=new Float64Array(n+1),phase=new Float64Array(n+1),turns=new Float64Array(n+1),first=loc.at(0)/piece;{
  // Every strand starts above the holes whose hair it carries.
  const from=takes/piece-first,w0=styleAt(min(n-1,floor(from))),start=w0.strands&&!w0.turned?PI/w0.strands:0;let z=height;for(let i=ceil(from),was=from;i<=n;was=i++){z-=(i-was)*piece/cont[max(0,i-1)];s[i]=z;phase[i]=start}
  z=height;for(let i=ceil(from)-1;i>=0;i--){const part=min(1,from-i),l=i>=last&&loc.hairs[i]>.5?part*piece/cont[i]:0;z+=l;s[i]=z
   const w=styleAt(i),o=ord[i],by=w.strands&&l>0?o*o*(3-2*o)*l*2*PI/pitch(w,wide[i]/2,cont[i]):0;phase[i]=phase[i+1]+by;turns[i]=turns[i+1]+(w.cross?0:by)}
 }
 // Loose hair that a comb or a finger turned with the loc, and that still lies as it was laid.
 let swirl=0;{
  const x=loc.style[held],made=x>=looks?starts[x-looks]:x===0&&loc.at(held)<first0-piece/2?starts[loc.values.start]:null,o=ord[max(0,held-3)],tidy=o*o*(3-2*o),pad=made&&styleAt(held).turned?aboveOf(made,loc.values):0
  if(pad>0&&pelt<1&&since<Infinity){
   let far=0;for(let k=0;k<loc.holes;k++)far+=hypot(at[2*k],at[2*k+1])/loc.holes;const near=.4*wide[held],curled=1/loc.values.coilRise,calm=swirls.calm+(curled-swirls.calm)*(1-tidy)
   swirl=(1-pelt)*swirlOf({far,near,high:height,long:max(0,since-pad)/curled+(pad+max(0,far-wide[held]/2))/calm});for(let i=0;i<=n;i++){phase[i]+=swirl;turns[i]+=swirl}
  }
 }
 const one=loc.plot.ids.map((id,q)=>{let from=Infinity,to=0;for(let i=n-1;i>=0;i--)if(loc.joins[i]>>>q&1&&s[i]>s[i+1]&&loc.hairs[i]>.5){from=min(from,max(height,s[i+1]));to=s[i]}return [id,from,to]}).filter(([,from,to])=>to>from)
 const S={loc,at,site,outer,inside,ridges,ridge,styleAt,n,skin,fresh,gathered,since,takes,pelt,height,base,held,swirl,s,phase,turns,wide,rolled:wide,pack,ord,cont,first,end:loc.at(last),length:s[0],one,joined:[],mat:0,calm:null,windows:new Map()}
 if(alone)S.calm=calmOf(S)
 if(pelt>0)spread(S)
 S.beads=beadsOn(S)
 return S
}
/** Hair in the pelt stands above its own hole: how far that is from its place in the loc, and from there how wide the loc is with its pelt and how dense. Hair without a hole here goes with the hair around it, but the width is that of the own hair. */
function spread(S){
 const {loc,at,outer,rolled,gathered,held,s,n}=S,count=loc.holes,R=rolled[held]/2,far=S.far=new Float32Array(loc.count),wide=rolled.slice(),pack=S.pack.slice(),xy=[0,0];let most=0
 for(let k=0;k<loc.count;k++){turned(S.site[k],S.turns[held],R/outer,xy);far[k]=hypot(at[2*k]-xy[0],at[2*k+1]-xy[1]);if(k<count)most=max(most,far[k])}
 S.top=heightAt(S,gathered);S.keep=keepOf(S);const high=S.joined.reduce((m,[,mm])=>max(m,mm),0)
 for(let i=0;i<n;i++){
  const z=s[i];if(z>high+1.5*most/lean+1&&!(calmAt(S,z)>0)||!(S.first+i>gathered/piece))continue
  const r=rolled[i]/2;let sum=0;for(let k=0;k<count;k++){const e=standsAt(S,k,max(0,z));turned(S.site[k],S.turns[i],r/outer,xy);const [x,y]=xy,a=x+(at[2*k]-x)*e,b=y+(at[2*k+1]-y)*e;sum+=a*a+b*b}
  // A round loc of even density has the mean square distance R^2 / 2.
  wide[i]=max(rolled[i],2*sqrt(2*sum/count));if(wide[i]>0)pack[i]*=(rolled[i]/wide[i])**2
 }
 S.wide=wide;S.pack=pack;S.base=max(.5,wide[held]/2);S.mat=matOf(S)
}
/** Height over the skin of a place, 0 below the skin [mm]. @param {object} S - result of `shapeOf` @param {number} x - number of the place, see loc.js */
export function heightAt(S,x){const q=x/piece-S.first;if(!(q>0))return S.s[0];const i=min(S.n-1,floor(q));return max(0,S.s[i]+min(1,q-i)*(S.s[i+1]-S.s[i]))}
/** How much hair k stands above its own hole at the height z, 0 to 1: in the sheet that the loc forms with its neighbours nearly all of it, above that less and less, because it leans in to the loc. */
function standsAt(S,k,z){const keep=S.keep[k],end=min(keep+1.5*S.far[k]/lean+.5,S.top),from=max(0,min(keep,end-.6*S.far[k]));return S.pelt*max(calmAt(S,z),(keep>0?1-ridge*min(1,z/keep):1)*(1-rise(z,from,max(end,from+.1))))}
/** How much of its place above its own hole the hair keeps that no hand has gathered, for every mm of height. @param {object} S - shape in the making
 * @equation width against the loose width = sqrt(packing of loose hair / packing); on its way along the loc the place changes by at most `lean` mm per mm of height
 */
function calmOf(S){
 const {loc,s,n}=S,across=max(.5,loc.wayIn),ways=(loc.skin-loc.at(loc.end))/across,stays=1-rise(ways,gathers.short,gathers.long),calm=new Float32Array(ceil(s[0])+2).fill(1),most=lean/across
 for(let i=0;i<n;i++)if(s[i]>s[i+1]&&loc.hairs[i]>.5){const own=max(stays,rise(sqrt(loc.laws.packLoose/max(1e-9,loc.packing[i])),gathers.drawn,gathers.own));for(let z=floor(s[i+1]);z<=ceil(s[i]);z++)calm[z]=min(calm[z],own)}
 for(let z=1;z<calm.length;z++)calm[z]=min(calm[z],calm[z-1]+most)
 for(let z=calm.length-2;z>=0;z--)calm[z]=min(calm[z],calm[z+1]+most)
 return calm
}
/** The same at any height, 0 for hair that a hand has gathered. */
function calmAt(S,z){const c=S.calm;if(!c)return 0;const q=min(c.length-1.001,max(0,z)),i=floor(q);return c[i]+(q-i)*(c[i+1]-c[i])}
/** Height up to which a loc has grown together with each of its neighbours [mm], as its own half of the hairs between them says it: `joined` of the shape, with their names.
 * @returns {Float32Array} for every hole that height, behind the borders near it; a hole in the middle follows the mean of all sides
 * @equation every 5 mm count as far as the 25 mm of loc around them hold what `joined.touching` asks for, half to twice of it gradually, and exactly that much counts half; from the skin on. Times (1 - round (far / farthest)^2) (1 - ragged tuft), see `edge`
 */
function keepOf(S){
 const {loc}=S,{ids,sides,x,y,width,depth}=loc.plot,keep=new Float32Array(loc.count);if(!ids.length)return keep
 const high=gripsOf(loc).map(list=>{let high=0;for(const [i,f] of list.entries()){const e=rise(log(max(1e-9,2*f/joined.touching)),-log(2),log(2));high+=(i?5:tools[0].over/2)*e;if(!(e>0))break}return high}).map(mm=>S.pelt*min(S.top,mm))
 S.joined=ids.map((id,i)=>[id,high[i]]).filter(([,mm])=>mm>1);if(!S.joined.length)return keep
 // Distance of a hole to the stretch of the border behind which a neighbour lies.
 const far=(k,[side,from,to])=>{const across=side<2?x[k]:y[k],beside=side<2?y[k]:x[k],half=(side<2?width:depth)/2;return hypot(half+(side%2?-across:across),max(0,from-beside,beside-to))}
 const mean=high.reduce((a,b)=>a+b,0)/high.length;for(let k=0;k<loc.count;k++){let sum=mean*.05,w=.05;sides.forEach((s,i)=>{const q=exp(-far(k,s)/2);sum+=q*high[i];w+=q});keep[k]=sum/w}
 let most=0;for(let k=0;k<loc.holes;k++)most=max(most,S.far[k]);for(let k=0;k<loc.count;k++)keep[k]*=(1-edge.round*(S.far[k]/max(.1,most))**2)*(1-edge.ragged*tuftAt(loc,x[k]/edge.tuft,y[k]/edge.tuft))
 return keep
}
/** Which tuft a hole belongs to, as a number from 0 to 1 that changes smoothly from one tuft to the next. */
function tuftAt(loc,x,y){
 const i=floor(x),j=floor(y),a=rise(x-i,0,1),b=rise(y-j,0,1),at=(p,q)=>draw(loc.seed,P.place,loc.id,(i+p+512)*1024+j+q+512,31)
 return (1-b)*((1-a)*at(0,0)+a*at(1,0))+b*((1-a)*at(0,1)+a*at(1,1))
}
/** Where a loc comes out of the mat that it forms with its neighbours [mm over the skin], 0 without a mat: there it has lost half of what the sheet is wider than the loc alone. The whole length, when it does not come out of it. */
function matOf(S){
 if(!S.joined.length)return 0;let low=S.n-1;while(low>0&&!(S.s[low]>0))low--;const sheet=S.wide[low]
 const left=j=>S.wide[j]-.5*(sheet+S.rolled[j]);for(let j=low-1;j>=0;j--)if(left(j)<0){const a=max(0,left(j+1));return S.s[j+1]+(S.s[j]-S.s[j+1])*a/(a-left(j))}
 return S.length
}
/** Loc on which the strands go once round [mm]: so that their hairs together are as long as the contour says.
 * @equation (2 pi r / pitch)^2 = contour^2 - 1, r^2 = mean square distance of the hairs from the middle; in a braid the mean square of the path of a strand. In a turned bundle r is its half width and contour the part of it that its surface hairs do not need for their waves: all hairs of a piece are equally long, those further in lie in higher waves
 * @limits in a rope a hair keeps its place in its strand, so hairs at the outside are drawn up to a third too long and hairs in the middle too short
 */
const pitch=(w,R,contour)=>w.turned?2*PI*R/sqrt(max(.04,((1-turnedBy.waves)*contour)**2-1)):2*PI*R*sqrt(w.cross?w.out*w.out*5/8+w.thick*w.thick/4:w.out*w.out+w.thick*w.thick/2)/sqrt(max(1.02,contour)**2-1)
/** Shares the holes among the strands, each strand gets the holes on its side, and gives every hole its place in its strand [share of the half width of the strand]. Hair without a hole here is shared out in the same way for itself. */
function strandsOf(w,at,holes,count){
 const m=max(1,w.strands),of=new Int8Array(count),y=new Float64Array(count),z=new Float64Array(count)
 for(const [first,n] of [[0,holes],[holes,count-holes]])for(let j=0,turn=Array.from({length:n},(_,k)=>first+k).sort((a,b)=>angle(at,a)-angle(at,b)||a-b);j<m&&n;j++){const own=turn.slice(round(j*n/m),round((j+1)*n/m)),p=placed(own.flatMap(k=>[at[2*k],at[2*k+1]]),own.length),far=p.reduce((s,q)=>max(s,q[4]),0)+.5;own.forEach((k,i)=>{of[k]=j;y[k]=p[i][2]/far;z[k]=p[i][3]/far})}
 return {of,y,z}
}
/** Place of a hole round the middle, 0 to 4 in quarter turns; no arc functions, because they differ between computers. */
const angle=(at,k)=>{const x=at[2*k],y=at[2*k+1],l=abs(x)+abs(y)||1;return y>=0?(x>=0?y/l:1-x/l):(x<0?2-y/l:3+x/l)}
const of=(list,i,f)=>list[i]+f*(list[min(list.length-1,i+1)]-list[i])
/** A place of the cross section, turned by an angle about the middle and made larger by `by`. @param {number[]} p - place, see `places` @param {number} angle - [rad] @param {number} by @param {number[]} to - x y */
const turned=(p,angle,by,to)=>{const c=by*cos(angle),s=by*sin(angle);to[0]=p[2]*c-p[3]*s;to[1]=p[3]*c+p[2]*s}
/** Outer shape of the loc at piece i + f and the angle a round its middle line, against its half width there: round, or the strands of a rope that lie round each other.
 * @equation strand j at the angle d from the direction: out + thick sqrt(1 - (d out / wide)^2), wide = thick x flat / up; the outermost one counts
 */
export function outline(S,i,f,a){
 const o=max(0,min(1,of(S.ord,i,f))),w=S.styleAt(i);if(o<.02||!w.strands||w.cross)return 1
 if(w.turned)return 1+o*ridgeAt(S.ridges,a-of(S.phase,i,f))
 const part=2*PI/w.strands;let d=(a-of(S.phase,i,f))%part;if(d<0)d+=part;if(d>part/2)d=part-d
 const half=PI*w.out/w.strands,wide=max(half*1.05,w.thick*1.6),q=min(1,d*w.out/wide);return (1-o)+o*(w.out+w.thick*sqrt(1-q*q))
}
/** How far the tufts of a turned bundle stand out at the angle a of its own hair, against its half width. */
function ridgeAt(ridges,a){let sum=0;for(const [m,high,at] of ridges)sum+=high*cos(m*a+at);return sum}
/** Piece of the loc at the height z over the skin, and how far z lies into it: 0 at its end towards the tip, 1 at its end towards the skin. */
export function pieceAt(S,z){
 if(!(z<S.s[0]))return [0,0];if(!(z>S.s[S.n]))return [S.n-1,1];let low=0,high=S.n;while(high-low>1){const mid=(low+high)>>1;if(S.s[mid]>z)low=mid;else high=mid}
 const span=S.s[low]-S.s[low+1];return [low,span>1e-9?(S.s[low]-z)/span:0]
}
/** Guide of the loc for the motion engine, at even places from the skin to the tip.
 * @param {object} S - result of `shapeOf` @param {number} count - pieces between the places @param {{bend:number,modulus:number}} hair - one dry hair of this head: stiffness against bending [N mm2] and against stretching [N/mm2]
 * @returns {{length:number,joined:[string,number][],one:[string,number,number][],mat:number,radii:number[],area:number[],packing:number[],holds:number[],mass:number[],bend:number[]}} length from the skin [mm]; the locs that it has grown together with, and how far from the skin [mm]; the locs that are one body with it, from where to where [mm]; where it comes out of the mat with them [mm], 0 without one; at every place: half width without the pelt around it [mm], hair in the cut (coils counted in) [mm^3 of hair per mm of loc], share of the cut that is hair, holds that a hair has there [per mm of hair], dry weight with residue and beads [g per mm of loc], stiffness against bending when it is dry [N mm2]
 * @equation the weight of every piece of the loc lies evenly over its own length and is shared between the two nearest places, as a straight line between places needs it: so the sum over the places, with half a step at both ends, is the weight of the whole loc, not about that much
 * @limits locs that are one body are as stiff as if all of them were equally thick. Between the skin and the loc every hair bends for itself
 */
export function guideOf(S,count,hair){
 const {loc,s,height}=S,out={length:S.length,joined:S.joined,one:S.one,mat:S.mat,radii:[],area:[],packing:[],holds:[],mass:[],bend:[]},step=S.length/count,grams=new Float64Array(count+1);let i=S.n
 // Where clippers left nothing there is still a place to count with: it weighs as much as one hair and is as stiff.
 const one=hairGrams*loc.area[0]
 // All hair between the skin and the loc hangs in the span there, also what lay on the scalp after the last retwist.
 let span=0;for(let j=S.held;j<S.n;j++)span+=loc.volume[j]*min(1,max(0,S.first+j+1-S.takes/piece))
 const lay=(from,to,g)=>{
  if(!(to-from>1e-9)){const x=max(0,min(count,to/step)),q=min(count-1,floor(x));grams[q]+=g*(q+1-x);grams[q+1]+=g*(x-q);return}
  for(let q=max(0,min(count-1,floor(from/step)));q<count&&q*step<to;q++){const a=max(from,q*step),b=min(to,(q+1)*step),x=(a+b)/2/step-q,part=g*(b-a)/(to-from);grams[q]+=part*(1-x);grams[q+1]+=part*x}
 }
 for(let j=0;j<S.n;j++){const g=gramsAt(loc,j),rooted=j<S.held?0:min(1,max(0,S.first+j+1-S.takes/piece));if(rooted>0)lay(0,height,g*rooted);if(rooted<1)lay(j===S.held?height:s[j+1],s[j],g*(1-rooted))}
 for(let q=0;q<=count;q++){
  const z=min(S.length,q*step);while(i>0&&s[i-1]<z)i--;const j=max(0,min(S.n-1,i-1)),low=z<height,wide=S.rolled[low?S.held:j],area=low?span/height:loc.volume[j]*S.cont[j]/piece
  out.radii.push(wide/2);out.area.push(area);out.packing.push(S.pack[j]);out.holds.push(loc.holds[j]);out.mass.push(max(one,grams[q]/(q&&q<count?step:step/2)))
  out.bend.push(max(hair.bend,bendingAt({hairs:loc.hairs[j],contour:S.cont[j],packing:wide>0?area/(PI/4*wide*wide):0,wide,holds:low?0:loc.holds[j],holdsHalf:loc.laws.packHold,body:1+S.one.reduce((n,[,from,to])=>n+(z>=from&&z<=to),0),...hair})))
 }
 return out
}

/** Where places across a loc are in space. A hair that keeps to its own hole runs beside the middle line of the loc, as far from it as its hole lies from the middle of the section, and so do the hairs of the locs around it: together they are one sheet, also where it leans over.
 * @returns {{steep:(D:Float64Array)=>number,put:(place:number[],apart:number[],over:number[],D:Float64Array,to:number[])=>void}} steep = sine of the angle between the loc and the skin, from the axes D of the loc; put = the place [across x, across y] of a hair, of which the share apart[0] stands over its own hole at `over`; apart[1], apart[2] = its place across the loc without waves
 * @equation place = middle + across + w (hole - across without waves) + what the sheet needs to stay as thick as the loc; w = its share
 * Where the sheet lies flat, hairs from holes one behind the other would all fall into one line. There it keeps the thickness of the loc: q (out - s t)/(1 + s), with t = direction of the loc, s = t out, q = height of the place in the cross section over its middle
 */
function sheet(way,{side,along,out,dip:[bowlX,bowlXY,bowlY]=[0,0,0]}){
 const steep=D=>max(0,D[9]*out[0]+D[10]*out[1]+D[11]*out[2])
 return {steep,put([x,y],[w,px,py],[a,b],D,to){
  for(let c=0;c<3;c++)to[c]=D[c]+x*D[3+c]+y*D[6+c]
  if(!(w>0))return;const s=steep(D);let q=0;for(let c=0;c<3;c++)q+=(px*D[3+c]+py*D[6+c])*out[c]
  q/=1+s;const up=bowlX*a*a+bowlXY*a*b+bowlY*b*b+q
  for(let c=0;c<3;c++)to[c]+=w*(a*side[c]+b*along[c]+up*out[c]-q*s*D[9+c]-px*D[3+c]-py*D[6+c])
 }}
}
/** Where a loc lies in the round body that it forms with others (`part` of its guide, made by `unite` in sim-engine.js): moves a place of its own round cut into its share of the common one. The guide runs in the middle of the common body there.
 * @param {object} part @param {object} way - axes along the guide @param {number} L - its length [mm] @returns {(z:number,R:number,to:number[])=>void} to = place across the loc [mm], R = its own half width at the height z
 * @equation round cut to half round, x to the outer side: X = (x + sqrt(1 - y^2))/sqrt 2, Y = sqrt 2 y; then the angle times 2 f and the radius over sqrt(2 f), f = share. Both keep every area, so the hair stays as dense as it is. `weight` mixes that with the own round cut
 * @limits two locs of different width lie in each other like pieces of a cake, not side by side with a straight border
 */
function inPart(part,way,L){
 const D=new Float64Array(12),n=part.weight.length-1,r2=Math.SQRT2;way.at(part.from,D);let sx=0,sy=0;for(let c=0;c<3;c++){sx+=part.side[c]*D[3+c];sy+=part.side[c]*D[6+c]}const l=hypot(sx,sy)||1;sx/=l;sy/=l
 return (z,R,to)=>{
  const q=max(0,min(n-1e-6,z/L*n)),i=floor(q),f=q-i,w=of(part.weight,i,f);if(!(w>0&&R>0))return
  const share=max(.01,min(1,of(part.share,i,f))),turn=of(part.turn,i,f),u=(to[0]*sx+to[1]*sy)/R,v=(to[1]*sx-to[0]*sy)/R;let x=(u+sqrt(max(0,1-v*v)))/r2,y=r2*v
  const a=abs(share-.5)<1e-9?0:angleOf(x,y)*(2*share-1),b=a+turn,g=1/sqrt(2*share);if(b!==0){const c=cos(b),d=sin(b),e=x;x=e*c-y*d;y=e*d+y*c}x*=g;y*=g
  const X=u+w*(x-u),Y=v+w*(y-v);to[0]=R*(X*sx-Y*sy);to[1]=R*(X*sy+Y*sx)
 }
}
/** How far the round body reaches from the guide of one of its locs, against the half width of that loc: 1 for a loc by itself. @param {object} h - guide @returns {(z:number)=>number} z = place along the guide [mm] */
export const reachOf=h=>{const p=h.part;if(!p)return ()=>1;const n=p.wide.length-1;return z=>{const q=max(0,min(n-1e-6,z/h.L*n)),i=floor(q);return of(p.wide,i,q-i)}}
/** Middle line of the hair of a hole at a height over the skin, without its waves. @param {object} S - result of `shapeOf` @param {{way:object,ground:object}} o - as for `hairsOf` @returns {(k:number,z:number)=>{at:number[],along:number[]}} place in space and direction of the loc there */
export function middles(S,{way,ground,part}){
 const {put}=sheet(way,ground),D=new Float64Array(12),share=part&&inPart(part,way,S.length),xy=[0,0]
 return (k,z)=>{const [i,f]=pieceAt(S,z),r=.5*(z<S.height?S.rolled[S.held]:S.rolled[i]*(1-f)+S.rolled[min(S.n-1,i+1)]*f),at=[0,0,0];turned(S.site[k],of(S.turns,i,f),r/S.outer,xy);share?.(z,r,xy);const [x,y]=xy;way.at(z,D);put([x,y],[S.pelt>0&&z<S.top?standsAt(S,k,z):0,x,y],[S.at[2*k],S.at[2*k+1]],D,at);return {at,along:[D[9],D[10],D[11]]}}
}

/** How a hair lies across its loc, by chance: where it wanders in a turned bundle, and whether it has left the strands. @param {object} S - result of `shapeOf` */
function acrossIn({loc,outer}){
 const wander={who:NaN,cell:NaN,from:[0,0],to:[0,0]}
 /** Where a hair lies in the cut of a turned bundle at its number x, as shares of the half width, and the square of its distance from the middle. Hair moves in and out on its way: its place wanders by chance to all sides and turns back at the surface, so the bundle stays evenly filled, and a hair passes the middle on a curve. */
 const moved=[0,0],inwards=(p,who,x)=>{
  let y=p[2]/outer,z=p[3]/outer,r2=y*y+z*z
  if(r2<1){
   const q=(x+1e4)/turnedBy.wanderMm,a=floor(q),f=rise(q-a,0,1),d=n=>{for(let c=0;c<2;c++)n[c]=2*draw(loc.seed,P.place,who,n===wander.to?a+1:a,42+c)-1}
   if(wander.who!==who||wander.cell!==a){if(wander.who===who&&wander.cell===a-1){wander.from[0]=wander.to[0];wander.from[1]=wander.to[1]}else d(wander.from);d(wander.to);wander.who=who;wander.cell=a}
   y+=turnedBy.wander*(wander.from[0]+(wander.to[0]-wander.from[0])*f);z+=turnedBy.wander*(wander.from[1]+(wander.to[1]-wander.from[1])*f);const r=hypot(y,z);if(r>1){const back=max(0,2-r)/r;y*=back;z*=back}r2=y*y+z*z
  }
  moved[0]=y;moved[1]=z;return r2
 }
 /** Which hairs have left the strands: those near the surface first, on some way along the hair.
  * @equation share that is still in them = order^2 (3 - 2 order): few leave at first, then many at once, as a twist opens
  * @source assumption, read off the photos of day 20 and month 5: a coil of three weeks shows hardly a hair outside, a loc of five months has almost none left inside
  */
 const left=(p,who,x,o)=>{
  if(o<=0)return 0;const q=(x+1e4)/11,a=floor(q),f=rise(q-a,0,1),d=min(1,p[4]/outer),r=(1-f)*draw(loc.seed,P.place,who,a,21)+f*draw(loc.seed,P.place,who,a+1,21),t=.5*d*d+.5*r,u=t<.5?2*t*t:1-2*(1-t)*(1-t);return rise(o*o*(3-2*o)-u,-.08,.08)
 }
 return {moved,inwards,left}
}
/** The loose tips of the hairs of a loc, for the drawing and for scissors: both mean the same hairs.
 * @param {object} S - result of `shapeOf`
 * @returns {(h:number,p:number[],who:number,gen:number,tip:number,speed:number,mm:number)=>{over:number,held:number,free:number,shows:boolean,turns:boolean}} for hair number h of the loc (-1 = a hair of a neighbour), at the place p of the cross section, with its tip there:
 *  over = hair that it has beyond the place where the loc ends [mm], held = hair from its tip to the first place where something holds it [mm], free = what is seen of that, shows = it stands off from the loc, turns = its end lies in the loc again, because something holds it beyond the end
 * @limits where the hairs around hold an end is drawn by chance, and no more than 10 mm of it are seen free. What a hook has drawn in at the end stays there until the end is cut or combed out
 */
export function tipsOf(S){
 const {loc,ord,n,first,outer}=S,{left,inwards}=acrossIn(S),grip=loc.laws.twistHolds,drawnIn=loc.get('drawnIn')
 /** Hair [mm] between a place and the next one where the hairs around hold it. These places lie fixed on every hair, so whoever cuts a free end shorter finds the rest of it free, and no more.
  * @equation distance to the next hold = -ln(1 - chance) / holds per mm, drawn anew in every piece */
 const upTo=(p,who,gen,from,speed)=>{
  for(let i=max(0,floor(from/piece)-first);i<n;i++){const at=(first+i)*piece,x=at-log(1-draw(loc.seed,P.hold,who,gen,1000+first+i))/((ends.holds+grip*ord[i]*left(p,who,at+1,ord[i]))*speed);if(x>from&&x<at+piece)return (x-from)*speed}
  return Infinity
 }
 return (h,p,who,gen,tip,speed,mm)=>{
  const x=max(tip,S.end),q=max(0,min(n-1,floor(x/piece-first))),over=max(0,(S.end-tip)*speed),own=h<0?1/max(.01,loc.holds[q]):(loc.firstHold(h)-tip)*speed,next=upTo(p,who,gen,x,speed)
  const free=max(0,min(over+.45*(mm-over),own,over+min(ends.most,next))),turns=over>.5&&(free<over||tip<drawnIn),from=turns?(tip<drawnIn?min(free,ends.turns):free):free-over
  return {over,held:min(own,over+next),free:turns?from:free,turns,shows:from>ends.shows&&(left(p,who,x+1,ord[q])>.5&&S.styleAt(q).turned?sqrt(inwards(p,who,x)):p[4]/outer)>.3+.6*draw(loc.seed,P.hold,who,gen,4)}
 }
}
/** All loose tips of a loc, see `tipsOf`. @returns {{h:number,tip:number,speed:number,mm:number,over:number,held:number,free:number,shows:boolean,turns:boolean}[]} h = number of the hair, tip = its place, mm = its length */
export function looseTips(S){
 const {loc,site}=S,c=loc.clock,of=tipsOf(S),all=[]
 for(let k=0;k<loc.count;k++){if(loc.out[k]||c.generation[k]<0||c.born[k]>loc.day)continue;const tip=loc.tipOf(k),root=loc.rootOf(k),mm=loc.lengthOf(k),speed=mm/(root-tip);if(root-tip<.3)continue;all.push({h:k,tip,speed,mm,...of(k,site[k],loc.who[k],c.generation[k],tip,speed,mm)})}
 loc.fallen.forEach((f,q)=>{if(!(f.root-f.tip>.5))return;const {mm}=fallenHair(loc,f),speed=mm/(f.root-f.tip);all.push({h:loc.count+q,tip:f.tip,speed,mm,...of(loc.count+q,site[f.k],loc.who[f.k],f.gen,f.tip,speed,mm)})})
 return all
}

/** Lines of the hairs of a loc.
 * @param {object} S - result of `shapeOf`
 * @param {object} o
 * @param {object|object[]} o.block - result of `readInside`, or all of them for this hair, ordered by `along` (`insideFor`) @param {number} [o.every] - distance of the points along a hair [mm] @param {(k:number)=>boolean} [o.want] - holes whose hairs are needed from end to end
 * @param {number|((k:number)=>number)} [o.stubs] - of all other hairs that stand in the skin, make so much from the skin on [mm]; 0 = leave them out
 * @param {object} [o.ties] - hairs that cross to or from a neighbour, see `crossersOf` in ties.js; without it every hair of the loc is drawn in it, and no other
 * @param {object} [o.part] - share of a body that it forms with others, see `inPart` @param {object} [o.way] - axes along the loc, see way.js @param {ArrayLike<number>} [o.holes] - x y z of every hole, in the axes of `way` [mm] @param {ArrayLike<number>} [o.exit] - direction in which every hair leaves the skin, in the same axes
 * @param {{side:number[],along:number[],out:number[],dip?:number[],above:(x:number,y:number,z:number)=>number}} [o.ground] - the skin under the loc: x and y of the section, direction out of it, its bend (height = a x^2 + b x y + c y^2), and the height of a place above it [mm]
 * @param {(hair:{hole:number,generation:number,points:Float32Array,places:Float32Array,count:number,step:number,whole:boolean,standing:boolean,height:number,cut:number,mm:number})=>void} take - gets every hair, from its root end to its tip: x y z of its points, their places along the loc [mm], hair between two points [mm]; `whole` = false when only its first part was made; `height` = 0 in the middle of the loc, 1 at its surface; `cut` = hair that was made before the tip [mm]; `mm` = its whole length; `guest` = its entry in `ties.guests` when it comes from a neighbour, then `hole` is a hole of that loc. The lists are used again for the next hair
 */
export function hairsOf(S,{block,every=.5,want=()=>true,stubs=0,way=upright,holes,exit,ground=level,ties=null,part=null},take){
 const {loc,at,site,outer,inside,styleAt,n,skin,s,phase,rolled,pack,ord,cont,gathered,since,pelt,takes}=S,v=loc.values,c=loc.clock,blocks=Array.isArray(block)?block:[block]
 const windowOf=q=>{let w=S.windows.get(q);if(!w){const d=t=>draw(loc.seed,P.place,loc.id,q,t),a=2*PI*d(11);w={c:cos(a),s:sin(a),row:d(12),col:d(13),flip:d(14)<.5?-1:1,block:blockOf(q,d(15))};S.windows.set(q,w)}return w}
 /** The block that a window is taken from: one of the two whose hair per mm of loc is nearest to that in the middle of the window, the nearer one more often. A mix of both would bend more sharply than either. */
 const blockOf=(q,chance)=>{
  const i=max(0,min(n-1,floor(((q+.5)*windowMm-1e4)/piece-S.first))),c=cont[i];let k=0;while(k<blocks.length-2&&c>blocks[k+1].about.along)k++
  return blocks.length>1&&chance<log(c/blocks[k].about.along)/log(blocks[k+1].about.along/blocks[k].about.along)?k+1:k
 }
 const wave=[0,0,0],two=[0,0,0],one=[0,0,0]
 /** Solved way of the hair at place p of the cross section in one window of a block, at the hair number g, for a share of hair [mm]. */
 const look=({about,shares,ways},p,g,phi,q,add)=>{
  const {rows,sites,places:total}=about,w=windowOf(q),far=p.length>5,y0=far?p[5]:p[2],z0=far?p[6]:p[3],y=w.c*y0+w.s*z0,z=(w.c*z0-w.s*y0)*w.flip,r=round(z/(sqrt(3)/2)),col=round(y-(r&1)/2),row=((r+2*floor(rows*w.row))%rows+rows)%rows,f=(((col+sites*w.col+g/(about.periodMm*about.along))%sites)+sites)%sites*total/sites,i=min(total-1,floor(f)),t=f-i,[a,b]=between(shares,phi)
  one[0]=one[1]=one[2]=0
  // A smooth line through the kept places (Catmull and Rom): with straight pieces between them a curl has corners.
  const o0=3*(row*total+(i+total-1)%total),o=3*(row*total+i),e=3*(row*total+(i+1)%total),e1=3*(row*total+(i+2)%total),t2=t*t,t3=t2*t,c0=.5*(2*t2-t-t3),c1=.5*(2-5*t2+3*t3),c2=.5*(t+4*t2-3*t3),c3=.5*(t3-t2)
  for(let h=0;h<2;h++){const part=h?b:1-b;if(!(part>0))continue;const d=ways[a+h];for(let k=0;k<3;k++)one[k]+=part*(c0*d[o0+k]+c1*d[o+k]+c2*d[e+k]+c3*d[e1+k])}
  const Z=one[2]*w.flip;add[0]=one[0];add[1]=w.c*one[1]-w.s*Z;add[2]=w.s*one[1]+w.c*Z
 }
 /** Solved way of a hair in this loc [mm]: from the block of the window that it is in, made as long as this hair is.
  * @equation along the loc x own/contour, own = hair per mm in the block; across it x sqrt((speed^2 - (own/contour)^2 along2) / across2), so that the hair keeps its length in the mean. Two windows that take over from each other are independent, so their mix is divided by the root of the sum of the squares of their shares
  * @limits the ways are stretched by up to 1.2 between two blocks and by more beyond the last one, so bends change by as much
  */
 const solved=(p,g,phi,cc,speed)=>{
  const q=(g+1e4)/windowMm,a=floor(q),f=(q-a)*windowMm,next=rise(f,windowMm-change,windowMm),e=1/sqrt(next*next+(1-next)*(1-next));wave[0]=wave[1]=wave[2]=0
  for(let m=0;m<2;m++){
   const w=(m?next:1-next)*e;if(!(w>0))continue;const b=blocks[windowOf(a+m).block],ahead=min(1.3,b.about.along/cc),beside=sqrt(max(0,speed*speed-ahead*ahead*b.along2)/b.across2)
   look(b,p,g,phi,a+m,two);wave[0]+=w*ahead*two[0];wave[1]+=w*beside*two[1];wave[2]+=w*beside*two[2]
  }
 }
 let points=new Float32Array(3*1024),places=new Float32Array(1024),bend=new Float32Array(1024),hand=new Float32Array(1024),coilX=new Float32Array(1024),coilY=new Float32Array(1024)
 const free0=coil(v),faster=free0.curvature/sqrt(1-v.coilRise*v.coilRise)/free0.curvature
 /** The tuft in which a hole stands: its middle on the section [mm], where its hairs are in their turn [turns], and whether they go round to the right. Tufts end at the parting. */
 const known=new Map(),tuftAround=([x,y])=>{
  const i=floor(x/tufts.mm),j=floor(y/tufts.mm);let best=null,least=Infinity
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){const key=(a+512)*1024+b+512;let c=known.get(key);if(!c){const d=q=>draw(loc.seed,P.place,loc.id,key,q);known.set(key,c={x:(a+.15+.7*d(51))*tufts.mm,y:(b+.15+.7*d(52))*tufts.mm,turn:d(53),right:d(54)<.5})}const far=hypot(c.x-x,c.y-y);if(far<least){least=far;best=c}}
  return best
 }
 /** How much of its curl a hair has at a place: heat and relaxers take it away, and hair from outside may never have had any (`by` = its share by nature). */
 const curledAt=(x,by)=>by*loc.curled[max(0,min(n-1,floor(x/piece-S.first)))],treated=loc.curled.some(q=>q<1)
 /** How much a loose end springs out of its coil here, against the usual 4C hair: as its curvature, 1 at most. */
 const springs=(x,by)=>min(1,free0.curvature/coil(usual).curvature)*curledAt(x,by)
 /** Own free coil of a hair: how far each of its points is beside its middle line [mm], for a hair that runs only across. Hair without any curl still lies in waves beside the others. */
 const coils=(who,gen,made,step,count,tuft,placeOf,by)=>{
  curl(v,loc.seed,who,gen,made,-step,count,bend,hand);if(treated||by<1)for(let i=0;i<count;i++){const q=max(waves,curledAt(placeOf(i),by));bend[i]*=q;hand[i]*=q}
  const turn=(draw(loc.seed,P.hand,who,gen)<.5)===(draw(loc.seed,P.look,who,gen,9)<tufts.same===tuft.right)?1:-1;if(turn<0)for(let i=0;i<count;i++)hand[i]=-hand[i]
  const reach=max(1,round(turnRound/2/step));let f=2*PI*(tuft.turn+tufts.apart*(2*draw(loc.seed,P.look,who,gen,8)-1)),sum=0;for(let i=0;i<min(count,reach);i++)sum+=hand[i]/bend[i]
  const whole=free0.twist/free0.curvature*(2*reach+1)
  for(let i=0;i<count;i++){sum+=(i+reach<count?hand[i+reach]/bend[i+reach]:0)-(i>reach?hand[i-reach-1]/bend[i-reach-1]:0);const w=bend[i]*faster,r=1/w;coilX[i]=r*cos(f);coilY[i]=r*sin(f);f+=w*step*max(-1,min(1,sum/whole))}
 }
 // place = where a hair is in the body of the loc: across it with its waves, and along it. apart = how much it keeps to its own hole instead, and its place across the loc without waves.
 const place=[0,0,0],apart=[0,0,0]
 /** Place of hair k in the strands at the border i of a piece, at the height z. */
 const inStrand=(k,i,R,turn,to)=>{
  const w=styleAt(i),own=inside(w);if(!w.strands){to[0]=to[1]=to[2]=NaN;return}
  const c=cont[min(n-1,i)],t=turn+2*PI*own.of[k]/w.strands,ct=cos(t),st=sin(t),out=w.out*R,s=w.thick*R,p=pitch(w,R,c)
  if(w.cross){to[0]=out*st+s*own.y[k];to[1]=.5*out*2*st*ct+s*own.z[k];to[2]=0;return}
  // Across the strand: away from the middle, and square to that and to its path. Steep strands are pressed flat by their neighbours, and where they have room beside them they fill it.
  const l=hypot(2*PI*out,p),up=p/l,round1=2*PI*out/l,flat=min(fills,.5*p/w.strands*round1/s),u=out+s*own.y[k],v1=s*flat*own.z[k]
  to[0]=u*ct-v1*up*st;to[1]=u*st+v1*up*ct;to[2]=-v1*round1
 }
 const s1=[0,0,0],s2=[0,0,0],xy=[0,0],share=part&&inPart(part,way,S.length),{moved,inwards,left}=acrossIn(S),tipOf=tipsOf(S)
 /** Place in a turned bundle. */
 const inBundle=(k,p,who,x,R,turn,to)=>{
  const u=inwards(p,who,x),[y,z]=moved,ct=cos(turn),st=sin(turn),r=R*(1+u*S.ridge[k]);to[0]=r*(y*ct-z*st);to[1]=r*(z*ct+y*st);to[2]=0;return u
 }
 /** Place of hair in the loc, from its number x. Hair that was gathered lay on the scalp for the length `run` before it came to the loc. Since then the new growth has lifted it, and the hair between its hole and the gathered part hangs there with even slack.
  * @equation the hair from the skin to the gathered part is since + run long and reaches over the height that an average hair fills with `since`
  */
 const lay=(run,x)=>!(x>gathered)?x:since===Infinity?x-run:since>1e-6?skin-(skin+run-x)*since/(since+run):gathered
 /** Place in the body of the loc, counted along a straight one: a hair with the place p in the cross section, at the hair number own. k = hole beside which it lies in a strand, run = its way over the scalp. `lead` 0 = without its waves. */
 const inBody=({k,p,who,run},own,speed,lead,at)=>{
  const x=lay(run,own),q=max(0,min(n-1e-6,x/piece-S.first)),i=floor(q),f=q-i,z=of(s,i,f),R=.5*(rolled[min(n-1,i)]*(1-f)+rolled[min(n-1,i+1)]*f),o=left(p,who,x,min(1,max(0,of(ord,min(n-1,i),f)))),cc=of(cont,min(n-1,i),f)
  const turn=phase[i]+f*(phase[i+1]-phase[i]),round2=S.turns[i]+f*(S.turns[i+1]-S.turns[i]),ct=cos(round2),st=sin(round2)
  let px=(p[2]*ct-p[3]*st)/outer*R,py=(p[3]*ct+p[2]*st)/outer*R,pz=0,own1=0
  if(o>.005){
   const w1=styleAt(i).turned,w2=styleAt(min(n-1,i+1)).turned;if(w1||w2){const r=R*sqrt(inBundle(k,p,who,x,R,turn,s1)),ahead=1/cc,round1=(phase[i+1]-phase[i])/piece*r;own1=o*min(sqrt(max(0,speed*speed-ahead*ahead-round1*round1)),max(0,turnedBy.room*R-r)/free0.radius)}if(w1&&w2){s2[0]=s1[0];s2[1]=s1[1];s2[2]=0}else{if(w1||w2){for(let c=0;c<3;c++)s2[c]=s1[c]}if(!w1)inStrand(k,i,R,turn,s1);if(!w2)inStrand(k,min(n-1,i+1),R,turn,s2)}if(!(s1[0]<=1e9)){s1[0]=s2[0];s1[1]=s2[1];s1[2]=s2[2]}if(!(s2[0]<=1e9)){s2[0]=s1[0];s2[1]=s1[1];s2[2]=s1[2]}
   if(s1[0]<=1e9){px+=(s1[0]*(1-f)+s2[0]*f-px)*o;py+=(s1[1]*(1-f)+s2[1]*f-py)*o;pz=(s1[2]*(1-f)+s2[2]*f)*o}
  }
  if(share){xy[0]=px;xy[1]=py;share(z,R,xy);px=xy[0];py=xy[1]}
  let dense=of(pack,min(n-1,i),f);apart[0]=0
  // Where the pelt leans, its hairs come closer to each other.
  if(pelt>0&&x>gathered&&(apart[0]=standsAt(S,k,max(0,z)))>0){apart[1]=px;apart[2]=py;const up=steep(way.at(max(0,z),L)),j=min(n-1,i);dense/=up+(1-up)*rolled[j]/S.wide[j]}
  const close=rise(dense,freely,densely);if(close>0){solved(p,own,dense,cc,speed);const y=wave[1];wave[1]=y*ct-wave[2]*st;wave[2]=wave[2]*ct+y*st}else wave[0]=wave[1]=wave[2]=0
  if(lead&&close<1){const e=1/sqrt(close*close+(1-close)*(1-close)),a=close*e,b=(1-close)*e*sqrt(max(0,speed*speed-1/(cc*cc)));wave[0]*=a;wave[1]=a*wave[1]+b*coilX[at];wave[2]=a*wave[2]+b*coilY[at]}
  // Hair that goes round in a strand has little length left for waves, and it hardly goes back in them: lower waves beside the loc with the full way to and fro along it would stand still at their turns and bend there like a broken wire. Hair numbers count up towards the skin, so the way along the loc counts down from it.
  const free=sqrt(max(0,1-o*o))*lead,more=own1*lead
  place[0]=px+wave[1]*free+(more?more*coilX[at]:0);place[1]=py+wave[2]*free+(more?more*coilY[at]:0);place[2]=max(.05,z+pz-wave[0]*free*free)
 }
 const A=new Float64Array(12),B=new Float64Array(12),L=new Float64Array(12),{side,along,out}=ground,{steep,put}=sheet(way,ground),spot=[0,0,0]
 /** The place of `inBody` in space; D gets the axes of the loc there. */
 const inSpace=({over},D)=>{way.at(place[2],D);put(place,apart,over,D,spot)}
 /** Keeps point i out of the skin. The skin is only known around the own section, so this ends 12 mm along the loc. */
 const clear=(i,least)=>{if(places[i]>12)return;const j=3*i,h=ground.above(points[j],points[j+1],points[j+2]);if(h<least)for(let c=0;c<3;c++)points[j+c]+=(least-h)*out[c]}
 /** Hair does not stretch: where the way of a hair changes faster than it is long, its neighbours on the hair give way. Steps may be shorter than the hair, because it bends between them. */
 const tighten=(count,step,fixed)=>{
  const most=1.12*step;for(let pass=0;pass<12;pass++){
   let any=false;for(let q=1;q<count;q++){
    const i=pass&1?count-q:q,b=3*i,a=b-3,x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2],l=sqrt(x*x+y*y+z*z);if(l<=most*1.02)continue
    any=true;const f=(l-most)/l,g=fixed&&i===1?0:.5*f,h=f-g;points[a]+=g*x;points[a+1]+=g*y;points[a+2]+=g*z;points[b]-=h*x;points[b+1]-=h*y;points[b+2]-=h*z
   }
   if(!any)return
  }
  // What is still too long after that follows the hair from its root end on.
  for(let q=1;q<count;q++){const b=3*q,a=b-3,x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2],l=sqrt(x*x+y*y+z*z);if(l>1.3*step){const f=1.3*step/l;points[b]=points[a]+f*x;points[b+1]=points[a+1]+f*y;points[b+2]=points[a+2]+f*z}}
 }
 /** Beads and cuffs press the hair together where they sit, and beside them it runs out again. */
 const press=count=>{for(let i=0;i<count;i++){
  // Where a hair gave way to its neighbours it lies a little further along the loc than its number says.
  way.at(places[i],A);const j=3*i,x=points[j]-A[0],y=points[j+1]-A[1],z=points[j+2]-A[2],d=x*A[9]+y*A[10]+z*A[11];let most=Infinity;for(const b of S.beads)most=min(most,snug*b.inner+runsOut*max(0,abs(places[i]+d-b.at)-b.long/2))
  const u=[x-d*A[9],y-d*A[10],z-d*A[11]],r=hypot(...u);if(r>most)for(let c=0;c<3;c++)points[j+c]-=(1-most/r)*u[c]
 }}
 const axis=[0,0,0],origin=[0,0,0]
 /** A place turned by an angle about an axis through p with the direction n. @equation Rodrigues */
 const about=(p,n0,n1,n2,angle,x,y,z)=>{const c=cos(angle),s=sin(angle),u=x-p[0],v=y-p[1],w=z-p[2],d=(n0*u+n1*v+n2*w)*(1-c);return [p[0]+c*u+s*(n1*w-n2*v)+d*n0,p[1]+c*v+s*(n2*u-n0*w)+d*n1,p[2]+c*w+s*(n0*v-n1*u)+d*n2]}
 let middle=new Float64Array(4*1025),runs2=new Float64Array(2*1025)
 /** Gives every stretch of a hair its real length. Its waves about its own middle line (the mean over one turn) are made higher or lower, until the line is as long as the hair.
  * @equation for every stretch of one turn: line^2 = middle^2 + (q waves)^2, from that q; twice, because a real coil is not even. First and last point stay where they are
  * @limits q from 0 to 2.5: a hair that is much longer than its way and has no waves at all stays too short
  */
 const lengthen=(count,step)=>{
  if(middle.length<4*(count+1)){middle=new Float64Array(8*count);runs2=new Float64Array(4*count)}
  const H=max(2,round(min(v.turnMm,longestTurn)/2/step)),real=1-(free0.curvature*step)**2/24
  for(let pass=0;pass<2;pass++){
   // Sums from the root on: of the places, and of the lengths of the line and of its middle.
   let x=0,y=0,z=0;middle[0]=middle[1]=middle[2]=0;for(let i=0;i<count;i++){x+=points[3*i];y+=points[3*i+1];z+=points[3*i+2];middle[3*i+3]=x;middle[3*i+4]=y;middle[3*i+5]=z}
   const mid=(i,to)=>{const h=min(i,count-1-i,H),a=3*(i-h),b=3*(i+h+1),w=1/(2*h+1);for(let c=0;c<3;c++)to[c]=(middle[b+c]-middle[a+c])*w}
   let [px,py,pz]=(mid(0,one),one),line=0,way1=0;runs2[0]=runs2[1]=0
   for(let i=1;i<count;i++){mid(i,one);const a=3*i;line+=hypot(points[a]-points[a-3],points[a+1]-points[a-2],points[a+2]-points[a-1]);way1+=hypot(one[0]-px,one[1]-py,one[2]-pz);[px,py,pz]=one;runs2[2*i]=line;runs2[2*i+1]=way1}
   for(let i=1;i<count-1;i++){
    const a=max(0,i-H),b=min(count-1,i+H),long=(b-a)*step*real,r=(runs2[2*b]-runs2[2*a])/long,m=(runs2[2*b+1]-runs2[2*a+1])/long,q=min(2.5,sqrt(max(0,1-m*m)/max(1e-3,r*r-m*m)));mid(i,one)
    for(let c=0;c<3;c++)points[3*i+c]=one[c]+q*(points[3*i+c]-one[c])
   }
  }
 }
 /** Spreads the first `last` points of a hair evenly over the line that they make. At its hole a hair has no waves yet, so its points would lie too close there and too far apart behind. */
 const even=last=>{
  if(last<2)return;let sum=0;runs2[0]=0;for(let i=0;i<=last;i++){const a=3*i;if(i)runs2[i]=sum+=hypot(points[a]-points[a-3],points[a+1]-points[a-2],points[a+2]-points[a-1]);middle[a]=points[a];middle[a+1]=points[a+1];middle[a+2]=points[a+2];middle[3*last+3+i]=places[i]}
  for(let i=1,j=1;i<last;i++){const goal=sum*i/last;while(j<last&&runs2[j]<goal)j++;const l=runs2[j]-runs2[j-1],t=l>1e-9?(goal-runs2[j-1])/l:0,b=3*j;for(let c=0;c<3;c++)points[3*i+c]=middle[b-3+c]+t*(middle[b+c]-middle[b-3+c]);const w=3*last+3+j;places[i]=middle[w-1]+t*(middle[w]-middle[w-1])}
 }
 /** Lays one hair. Way along it: hair numbers from the skin on, 0 at the skin of today, `give` where the loc takes the hair.
  * @param {object} one - k, p, who, over, run as for `inBody`; zero = place of the skin for this hair; start, exit = its hole and its direction there; give; guest = what else is known about a hair of a neighbour.
  *  turn = how much longer its way over the scalp has become since it grew [mm]: the parting changed, and the loc stands in another place now. The hair takes that from its waves behind the place where the loc takes it, over `reach` mm
  *  A loose root end that is wound into another loc begins there instead: start = that place, exit = direction from there to this loc, along = direction in which it goes round there, wound = hair that does [mm], low = height of that place [mm]
  */
 const hair=(one,gen,tip,root,speed,standing,{cut,ageing,by},upTo,piece0,place0=-1)=>{
  const {p,who,zero,start:[x0,y0,z0],exit:[e0,e1,e2],guest,along:turns1,wound=0,low=0,turn=0}=one,first=standing||!!turns1;tip+=turn;root+=turn;const mm=(root-tip)*speed,all=max(3,ceil(mm/every)+1),step=mm/(all-1),part=min(all,max(3,ceil(upTo/step)+2)),count=min(all,part+ceil(1.5*max(3,min(v.turnMm,longestTurn))/step)),stands=zero-root,length=zero-tip
  if(places.length<count+8){const room=2*count+16;points=new Float32Array(3*room);places=new Float32Array(room);bend=new Float32Array(room);hand=new Float32Array(room);coilX=new Float32Array(room);coilY=new Float32Array(room)}
  const tuft=tuftAround(one.over);coils(who,gen,cut+mm,step,min(all,count+8),tuft,i=>zero-stands-(root-tip)*i/(all-1),by)
  inBody(one,zero-one.give-.01,speed,0,0);inSpace(one,B);let [ex,ey,ez]=spot;const high=place[2],swirl=standing&&!guest&&!turns1?S.swirl:0
  if(swirl)[ex,ey,ez]=about(B,B[9],B[10],B[11],-swirl,ex,ey,ez)
  const chord=swirl?wayRound(hypot(one.over[0],one.over[1]),hypot(ex-B[0],ey-B[1],ez-B[2]),high,swirl):hypot(ex-x0,ey-y0,ez-z0),f0=x0-one.over[0]*side[0]-one.over[1]*along[0],f1=y0-one.over[0]*side[1]-one.over[1]*along[1],f2=z0-one.over[0]*side[2]-one.over[1]*along[2]
  // A resting hair makes no more hair, so it has less to span with. When that is too little it slides through the loc.
  const from=first?stands+wound/speed:0;let give=one.give;const slip=first?max(0,1.06*chord/speed-(give-from)):0;give+=slip
  const slack=max(1,(give-from)*speed/chord),bow=min(1,(slack-1)/.35),t0=chord*(.25+.75*bow),t1=chord*(.35+.65*bow),amp=sqrt(max(0,1-1/(slack*slack)))
  // Where the loc takes the hair over. A hair right under the loc still begins at its hole.
  const begins=first?max(from,give-1.5):give-1.5
  const reach=turn?max(.5,min(length-give,max(18,4*abs(turn)))):1,back0=a=>turn*min(1,max(0,(a-give)/reach)) // from the new way back to the place that the hair has in the loc
  // A hair that does not reach the loc stands by itself.
  const alone=standing&&!guest?1-rise(length-from,.6*(give-from),1.1*(give-from)):0,far=p[4]/outer
  // Its tip. When something holds it beyond the end of the loc, it turns round there and lies in the loc again, at another place of the cross section.
  const {over,free,shows,turns:back1}=tipOf(guest?-1:standing?one.k:loc.count+place0,p,who,gen,tip-back0(length),speed,mm),turns=back1&&(takes-S.end)*speed>2*ends.turns,lowest=S.end+.8*max(0,takes-S.end)
  let other=null;if(turns){const d=i=>draw(loc.seed,P.hold,who,gen,i),a=2*PI*d(6),r=outer*sqrt(d(7));other={...one,p:[0,0,r*cos(a),r*sin(a),r]}}
  let lone=null;if(alone>0){const {curvature,twist}=curl(v,loc.seed,who,gen,cut+mm,-every,count),a=2*PI*draw(loc.seed,P.look,who,gen,7),ca=cos(a),sa=sin(a);if(treated||by<1)for(let i=0;i<count;i++){const q=max(straightest,curledAt(zero-stands-i*every/speed,by));curvature[i]*=q;twist[i]*=q}lone=line(curvature,twist,every,[e0,e1,e2],[0,1,2].map(q=>ca*side[q]+sa*along[q]+.2*out[q]))}
  for(let i=0;i<count;i++){
   const a=stands+(root-tip)*i/(all-1),x=zero-a,j=3*i
   let X=0,Y=0,Z=0,W=0
   if(a<give+1.5){
    const f=(a-from)/max(.01,give-from),q=min(1,max(0,f)),q2=q*q,q3=q2*q,h00=2*q3-3*q2+1,h10=q3-2*q2+q,h01=3*q2-2*q3,h11=q3-q2
    const w=turns1&&a<from?1:amp*min(1,(a-from)/2.5),wa=coilX[i]*w,wb=coilY[i]*w
    X=h00*x0+h10*t0*e0+h01*ex+h11*t1*B[9];Y=h00*y0+h10*t0*e1+h01*ey+h11*t1*B[10];Z=h00*z0+h10*t0*e2+h01*ez+h11*t1*B[11];W=low+q*(high-low)
    const near=turns1?0:tufts.lean*4*q*(1-q),nx=near*(tuft.x-one.over[0]),ny=near*(tuft.y-one.over[1]);X+=nx*side[0]+ny*along[0];Y+=nx*side[1]+ny*along[1];Z+=nx*side[2]+ny*along[2]
    // Round the foot of the loc: about the direction out of the skin at first, about the loc where it takes the hair.
    let n0=0,n1=0,n2=0,m0=0,m1=0,m2=0,angle=0
    if(swirl){
     n0=out[0]+q*(B[9]-out[0]);n1=out[1]+q*(B[10]-out[1]);n2=out[2]+q*(B[11]-out[2]);const l=1/(hypot(n0,n1,n2)||1);n0*=l;n1*=l;n2*=l;axis[0]=f0+q*(B[0]-f0);axis[1]=f1+q*(B[1]-f1);axis[2]=f2+q*(B[2]-f2);angle=swirl*q2
     const [a0,a1,a2]=about(axis,n0,n1,n2,angle,X,Y,Z);X=a0;Y=a1;Z=a2;m0=X-axis[0];m1=Y-axis[1];m2=Z-axis[2]
    }
    // The part that is wound round hairs of the other loc runs on there, turn beside turn.
    if(turns1&&a<from){const back=windRise*(from-a)*speed;X-=back*turns1[0];Y-=back*turns1[1];Z-=back*turns1[2]}
    // The line keeps so far off the skin that the coil has room.
    const room=.06+w*hypot(coilX[i],coilY[i])-ground.above(X,Y,Z);if(room>0&&(i||turns1)){X+=room*out[0];Y+=room*out[1];Z+=room*out[2]}
    // Its coil goes round this line: the two directions across the loc, turned the shortest way from the direction of the loc to the direction of the line.
    const g00=6*q2-6*q,g10=3*q2-4*q+1,g11=3*q2-2*q;let u=g00*(x0-ex)+g10*t0*e0+g11*t1*B[9],v1=g00*(y0-ey)+g10*t0*e1+g11*t1*B[10],w1=g00*(z0-ez)+g10*t0*e2+g11*t1*B[11]
    if(swirl){const r=about(origin,n0,n1,n2,angle,u,v1,w1),g=2*swirl*q;u=r[0]+g*(n1*m2-n2*m1);v1=r[1]+g*(n2*m0-n0*m2);w1=r[2]+g*(n0*m1-n1*m0)}
    const l=sqrt(u*u+v1*v1+w1*w1)||1;u/=l;v1/=l;w1/=l
    const c0=B[10]*w1-B[11]*v1,c1=B[11]*u-B[9]*w1,c2=B[9]*v1-B[10]*u,cs=B[9]*u+B[10]*v1+B[11]*w1,sx=wa*B[3]+wb*B[6],sy=wa*B[4]+wb*B[7],sz=wa*B[5]+wb*B[8],k1=(c0*sx+c1*sy+c2*sz)/max(.1,1+cs)
    X+=cs*sx+c1*sz-c2*sy+k1*c0;Y+=cs*sy+c2*sx-c0*sz+k1*c1;Z+=cs*sz+c0*sy-c1*sx+k1*c2
   }
   if(a>begins){
    const w=rise(a,begins,give+1.5),own=x+slip-back0(a),m=turns?(own-S.end)*speed:Infinity
    if(m<ends.turns){const x1=min(lowest,S.end+(m>-ends.turns?.5*(m*m/ends.turns+ends.turns):-m)/speed),t=rise(-m,-ends.turns,ends.turns);inBody(other,x1,speed,1,i);if(t<1){const [u,v2,w2]=place;inBody(one,x1,speed,1,i);place[0]+=(u-place[0])*t;place[1]+=(v2-place[1])*t;place[2]+=(w2-place[2])*t}}
    else inBody(one,own,speed,1,i)
    inSpace(one,A);X+=(spot[0]-X)*w;Y+=(spot[1]-Y)*w;Z+=(spot[2]-Z)*w;W+=(place[2]-W)*w}
   if(lone){const q=3*min(i,lone.length/3-1);X+=(x0+lone[q]-X)*alone;Y+=(y0+lone[q+1]-Y)*alone;Z+=(z0+lone[q+2]-Z)*alone;W*=1-alone}
   points[j]=X;points[j+1]=Y;points[j+2]=Z;places[i]=W
   if(a<give+1.5&&(i||!standing))clear(i,.06)
  }
  // A loose tip has its own free shape from its first tangle on, and stands off from the loc when it lies near the surface.
  if(count===all&&alone<.5&&(shows||over>.5&&!turns)){
   const back=max(2,round((turns||shows?free:over)/every)),e=count-1-back
   if(e>2){
    const {curvature,twist}=curl(v,loc.seed,who,gen,cut+back*every,-every,back+1),g=3*e,ax=points[g]-points[g-6],ay=points[g+1]-points[g-5],az=points[g+2]-points[g-4],l=hypot(ax,ay,az)||1,ang=2*PI*draw(loc.seed,P.hold,who,gen,5),ca=cos(ang),sa=sin(ang)
    if(treated||by<1){const q=max(straightest,curledAt(tip,by));for(let i=0;i<=back;i++){curvature[i]*=q;twist[i]*=q}}
    way.at(places[e],A);let ux=points[g]-A[0],uy=points[g+1]-A[1],uz=points[g+2]-A[2];const d=ux*A[9]+uy*A[10]+uz*A[11];ux-=d*A[9];uy-=d*A[10];uz-=d*A[11];const r=hypot(ux,uy,uz)||1
    const steep1=draw(loc.seed,P.hold,who,gen,8)**2,off=(ends.straight+(ends.off-ends.straight)*springs(tip,by))*steep1*steep1,loose1=line(curvature,twist,every,[ax/l+off*ux/r,ay/l+off*uy/r,az/l+off*uz/r],[0,1,2].map(q=>ca*A[3+q]+sa*A[6+q]+.3*A[9+q])),low=places[e]
    for(let i=1;i<=back;i++){const f=3*i,x=loose1[f],y=loose1[f+1],z=loose1[f+2];points[g+f]=points[g]+x;points[g+f+1]=points[g+1]+y;points[g+f+2]=points[g+2]+z;places[e+i]=min(S.length,max(0,low+x*A[9]+y*A[10]+z*A[11]));clear(e+i,.06)}
   }
  }
  lengthen(count,step);if(standing)even(min(count-1,round(rootZone/step)));for(let i=1;i<count&&places[i]<=12;i++)clear(i,.06)
  tighten(count,step,standing) // of a part, one turn and a half more than needed is made, because a hair gives way to what comes behind
  if(S.beads.length)press(part)
  take({hole:guest?guest.hole:one.k,generation:gen,part:piece0,q:place0,points,places,count:part,step,whole:part===all,standing,height:far,cut,ageing,mm,guest})
 }
 const three=(list,k)=>[list[3*k],list[3*k+1],list[3*k+2]],own=(k,run)=>({k,p:site[k],who:loc.who[k],zero:skin+run,start:holes?three(holes,k):[at[2*k],at[2*k+1],0],exit:exit?three(exit,k):out,over:[at[2*k],at[2*k+1]],run,turn:run-loc.run[k],give:since===Infinity?skin-takes:since>1e-6?(skin-takes)*(1+run/since):run})
 for(let k=0;k<loc.count;k++){
  if(loc.out[k]||c.generation[k]<0||c.born[k]>loc.day)continue
  const upTo=want(k)&&!ties?.gone.has(k)?ties?.until.get(k)??Infinity:typeof stubs==='function'?stubs(k):stubs;if(!(upTo>0))continue
  const tip=loc.tipOf(k),root=loc.rootOf(k),mm=loc.lengthOf(k);if(root-tip<.3)continue
  hair(own(k,loc.runNext[k]),c.generation[k],tip,root,mm/(root-tip),true,standingHair(loc,k),upTo,loc.breaks[k])
 }
 loc.fallen.forEach((f,q)=>{
  if(!want(f.k)||!(f.root-f.tip>.5))return
  const led=ties?.led.get(q);if(led===null)return // it lies in a neighbour
  const known=fallenHair(loc,f),{mm}=known,one=own(f.k,loc.run[f.k]);hair(led?{...one,start:led.at,exit:led.exit,along:led.along,low:led.low,wound:led.woundMm,give:one.zero-led.from}:one,f.gen,f.tip,f.root,mm/(f.root-f.tip),false,known,Infinity,f.part,q)
 })
 // Hairs of the neighbours that have grown into this loc or lie in it. They run at its surface, on the side that they come from, in the ring of places right outside its own.
 if(ties?.guests.length){
  const ring=outside(loc.holes),free=new Set(ring.keys())
  for(const x of ties.guests){
   const [i,f]=pieceAt(S,x.height);let best=0,most=-Infinity;for(const q of free){const p=ring[q];turned(p,of(S.turns,i,f),1/p[4],xy);const d=xy[0]*x.side[0]+xy[1]*x.side[1]-.02*(p[4]-outer);if(d>most){most=d;best=q}}if(free.size>1)free.delete(best)
   let near=0,least=Infinity;for(let k=0;k<loc.holes;k++){const d=hypot(site[k][2]-ring[best][2],site[k][3]-ring[best][3]);if(d<least){least=d;near=k}}
   const from=min(takes-.01,(S.first+i+f)*piece),zero=from+x.give
   hair({k:near,p:ring[best],who:x.who,over:[at[2*near],at[2*near+1]],run:0,zero,start:x.at,exit:x.exit,along:x.along,low:x.low,wound:x.woundMm,give:x.give,guest:x},x.generation,x.tip+zero,x.root+zero,x.speed,x.standing,x,Infinity,x.part)
  }
 }
}
/** What a standing hair made before its present tip: it grew longer than `startMm` before day 0, or its end was cut off since. `ageing` = share of its growing time that each mm took, see `lay` in days.c.
 * @param {object} loc @param {number} k - hole @returns {{cut:number,ageing:number}} */
export const standingHair=(loc,k)=>({cut:max(0,loc.clock.made(k)-loc.lengthOf(k)),ageing:loc.clock.ageing(k),by:1-loc.straight[k]})
/** Hair that a fallen hair still has [mm], how much it had made before its present tip, and `ageing` as above. Hair from outside has neither a fine start nor an age. @param {object} loc @param {{k:number,gen:number,tip:number,root:number,speed:number,old:boolean,zero:number,born:number}} f - see `loc.fallen` */
export const fallenHair=(loc,f)=>({mm:mmBetween(f.tip,f.root,f.speed,f.old,f.zero),cut:f.ageing>0?max(0,madeBefore(loc,f)):200,ageing:f.ageing,by:1-loc.straight[f.k]})
const madeBefore=(loc,{k,gen,old,tip,born,speed})=>{const way=tip-born-loc.run[k];return (old||gen===0?loc.madeAt[k]:0)+way*(way>0?speed:1)}
/** Flat skin under an upright loc. */
const level={side:[1,0,0],along:[0,1,0],out:[0,0,1],above:(x,y,z)=>z}
