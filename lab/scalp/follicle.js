// Every hair root of the head: where its opening lies, how it leaves the skin and
// what shape it has below. Three steps:
//  1. unitField   places the small hair groups (follicular units) for the whole head at once.
//                 A section then takes the groups that lie inside it. So groups never overlap
//                 across a border and the order in which sections are asked for does not matter.
//  2. holeRecords gives every group the number of hairs that belongs to it and draws the shape, grip and
//                 phase of each root. A hole then is the same in every piece of scalp that contains it,
//                 so a new parting only moves the borders. How many holes a piece has is a result.
//     rootRecords does the same for cases from before the growth engine: there the simulator has a fixed
//                 number of hairs for a section, and the groups are filled until it is met.
//  3. folliclePath returns one root as a curve from the opening down to the bulb or club.
//
// A coiled root is a bow with a hook at its lower end (research note 03). The angle runs from the
// skin plane inwards: 90 is straight down, 180 is level, back under the opening. "Side" is positive
// where the free hair leans.
//
// Lengths in mm, places (u, v) in radians, angles in degrees unless a name says otherwise.
import {uniform} from '../cycles.js'
import {areaAt} from '../hair/areas.js'
import {surfaceGuard} from '../skin-correction.js'
import {defaults,evidence,normalQuantile,normalShare} from './evidence.js'
import {layoutAt,scalpPoint,turnAbout} from './regions.js'
const {PI,ceil,cos,exp,floor,hypot,max,min,round,sin,sqrt,tanh}=Math

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'root-count-fixed',where:'rootRecords, hairsPerUnit',what:'The number of hairs of a section comes from the engine and is kept. Differences in hair density between regions only move hairs within a section.',
  why:'Saved cases name every hair by its number.',effect:'The front edge is thinner only inside the first row of sections, and those hairs stand a little closer behind it. Sides and top get the same density.',evidence:'assumption'},
 {id:'root-spacing',where:'unitField, shake',what:'Groups start on shaken strips and are pushed apart in 24 rounds. The smallest distance of 0.92 mm (at 78 per cm2) is reached within 1 %, it is not enforced.',
  why:'It gives nearly the spacing of throwing darts with a smallest distance, but it is even across all borders and depends on the seed only.',effect:'Nearest neighbours are more alike (0.98 to 1.02 mm) than with darts (0.92 to 1.11 mm).',evidence:'derived'},
 {id:'root-density-grid',where:'unitField',what:'The group density of the regions is read every 3.7 mm and joined by straight lines.',why:'Speed.',effect:'Below 0.5 %.',evidence:'derived'},
 {id:'root-map-edge',where:'unitField, locate',what:'Groups that are pushed over the edge of the head map are put back on it.',why:'The map ends there.',effect:'Only in the outermost 1.6 mm, beyond the hair sections.',evidence:'assumption'},
 {id:'root-unit-size',where:'hairsPerUnit',what:'A group has 1 to 5 hairs. Outside that range only when the count of the section cannot be met: then groups are left without hair, or get more than 5.',
  why:'The formula of note 04 fits six counted mixtures for 1 to 5 hairs.',effect:'`empty` and `crowded` in the records tell how many groups this concerned.',evidence:'derived'},
 {id:'root-front-edge',where:'hairsPerUnit',what:'Hairs per group grow from 1 at the front edge to the usual number 10 mm behind it, along a straight line. The nape and the edges round the ears have no such zone.',
  why:'Hairline surgeons place single hairs in the first cm (04-U39). Nobody counted them.',effect:'Look of the hairline.',evidence:'assumption'},
 {id:'root-lone-unit',where:'rootRecords',what:'A section so small that no group lies in it gets one group in its middle.',why:'The engine always gives at least 4 hairs.',effect:'That group may stand closer than 0.9 mm to another section\'s group. `lone` in the records tells.',evidence:'assumption'},
 {id:'hole-density',where:'sizesOf, holeRecords',what:'How the density of hair changes over the head comes from three places that were counted on 427 people of African descent (crown, back, temple). Front, side and nape are set between them. `factor` of the layout table is not used here.',
  why:'It is the only count by place in people with this hair (Loussouarn et al. 2016, see `areas` in lab/hair/variables.js). The layout table mixes other groups of people.',effect:'The mean of the whole head is 5 % above the setting, which is the mean of the three places.',evidence:'derived'},
 {id:'hole-size',where:'groupSize',what:'A group has 0 to 5 hairs, by chance around the mean of its place. More than 5 per group are never drawn. A head with fewer hairs than groups leaves groups without hair.',
  why:'The formula of note 04 fits six counted mixtures for 1 to 5 hairs. Sparse heads were not counted by group.',effect:'Above 5 hairs per group (390 holes per cm2 at 78 groups) the density of the setting is not reached. The density of the settings ends at 340.',evidence:'derived'},
 {id:'hole-clump',where:'holeRecords',what:'Hairs of one group share direction and bend as the 4 hairs of a clump do in older cases.',
  why:'What neighbours share has to belong to the group, or it would change with the parting. Hairs that leave the skin together also lean together.',effect:'How orderly neighbours look.',evidence:'assumption'},
 {id:'root-row',where:'drawRoots',what:'Hairs of a group stand in one straight row, one hair width to 0.2 mm apart. In 60 % of the groups the row lies across the flow, in the others at any angle.',
  why:'Only the share and the spacing were published (04-U26, U37).',effect:'Real groups also form triangles. A row can reach 0.4 mm over the border of its section.',evidence:'derived'},
 {id:'root-clump',where:'drawRoots',what:'The 4 hairs of a clump lean and bend nearly the same way: their direction differs by 0.4 of directionScatter, their bend by 13 degrees. Two neighbouring clumps are drawn apart from each other.',
  why:'Hairs of one curl clump share the direction of the bend (03-S27, S36). Inside one photograph roots differed little (03-P15, P21, P22). How far this likeness reaches over the scalp is unknown.',effect:'How orderly neighbours look.',evidence:'assumption'},
 {id:'root-clump-match',where:'handOut',what:'Hairs are given to clumps by sorting both in bands. A clump can take hairs from up to three neighbouring groups.',
  why:'Clumps have 4 hairs, groups 1 to 5.',effect:'The middle of a clump lies about 1.4 mm from where the older drawing had it. For about 5 % of clumps that drawing chose the opposite end of the section.',evidence:'assumption'},
 {id:'root-turn-ends',where:'turnTable, turnFrom',what:'Below the 10th and above the 90th percentile the bend runs straight to 14 and 129 degrees. With follicleTurn above 1 the part over 129 is squeezed so that it stays under 165.',
  why:'14 roots were measured, the largest bend was 129. A root cannot turn back up to the skin.',effect:'At follicleTurn 1 nothing is squeezed.',evidence:'derived'},
 {id:'root-hook-ends',where:'hookTable',what:'The hook runs from 0 to 101 degrees, straight beyond the outer percentiles.',why:'21 bulbs were measured.',effect:'Rare shapes only.',evidence:'derived'},
 {id:'root-hook-link',where:'drawRoots',what:'Roots with a strong bend get a weaker hook (correlation -0.43).',why:'Hook 27 degrees in the strongly bent group, 47 in the open one (03-P21, P22).',effect:'Shape only.',evidence:'derived'},
 {id:'root-exit-spread',where:'exitFrom',what:'A root that bends more leaves flatter: 0.39 degrees per degree. The spread shrinks where hairs lie flat: full above 35 degrees, none at 5.',
  why:'The slope was measured on 13 roots (03-M01). The shrinking keeps hairs from leaving into the skin.',effect:'The mean of a region stays the value of regions.js.',evidence:'assumption'},
 {id:'root-exit-caps',where:'exitFrom, drawRoots',what:'Exit angles are kept between 5 and 120 degrees, and exit plus bend stay below 179.9.',why:'Below 5 the hair would run inside the skin. Above 180 a root would turn back up.',
  effect:'`capped` in the records counts these hairs. With the default settings about 13 in 100, nearly all because exit plus bend would pass 179.9: such a root leaves a little flatter than drawn.',evidence:'assumption'},
 {id:'root-hook-cap',where:'drawRoots',what:'A hook stops when the bulb points 10 degrees downwards. It never turns the bulb back up.',why:'Bend and hook were measured on different roots, so some drawn pairs do not fit together.',effect:'`capped.hooked` counts them: about 1 in 400 with the default settings, more when hairs leave flat.',evidence:'assumption'},
 {id:'root-longest',where:'drawRoots',what:'A growing root is at most 7.1 mm long. If a flat root would need more to reach its depth, it stays shallower.',why:'7.1 mm is the longest graft in note 03 (D15).',effect:'None with the default settings. With exitBlend 0 roots at the temple become shallower. `capped.long` counts them.',evidence:'assumption'},
 {id:'root-two-shapes',where:'bowOf',what:'Where along the root the bend and the hook start is known for two shapes (bend 46 and 98 degrees). Between them it is mixed, outside them the nearer one is used.',
  why:'Only two follicles with a full centre line exist (03, table A and B).',effect:'Shape between the end points.',evidence:'derived'},
 {id:'root-depth-range',where:'drawRoots',what:'Growing roots stay between 1.8 spreads above and 2.1 below the mean depth: 2.0 to 3.4 mm by default. The curve is flatter than a bell so that mean and SD still fit.',why:'Published lowest and highest values (03-M02), and SD (03-P20).',effect:'No very shallow and no very deep roots.',evidence:'derived'},
 {id:'root-depth-link',where:'drawRoots',what:'Strongly bent roots reach 0.2 mm less deep than open ones (correlation -0.3).',why:'2.6 against 2.8 mm in two groups of 7 and 6 roots (03-P21, P22).',effect:'Keeps bent roots from getting too long. 13 % are still longer than 4.3 mm, the longest one published.',evidence:'derived'},
 {id:'root-depth-place',where:'drawRoots',what:'Depth is the same in every region.',why:'Crown and back had much the same depth (03-D10, D11). Coiled hair was never measured by region.',effect:'None known.',evidence:'assumption'},
 {id:'root-flat-bow',where:'folliclePath',what:'A root bends in one plane. Its twist, less than one turn, is left out.',why:'No source gives its size (03-S34, S40).',effect:'Roots look flatter than real ones.',evidence:'assumption'},
 {id:'root-resting-shape',where:'folliclePath, drawRoots',what:'A resting root is the upper part of the growing one without hook, down to 1.2 mm (SD 0.12, 1.0 to 1.7).',why:'No picture of a resting coiled root exists (03-M03).',effect:'Where resting hairs hold.',evidence:'assumption'},
 {id:'root-shrinking',where:'drawRoots, settlePhase',what:'A shrinking root sits at a random point between its growing and its resting depth, its hook fading in step. Without a growth cycle 1 % of all hairs shrink.',why:'2 weeks of 4 years (04). The way up was not measured in mm.',effect:'About 1 hair in 100.',evidence:'assumption'},
 {id:'root-still-phase',where:'settlePhase',what:'Without a growth cycle of the case the phase of a hair does not change with the day.',why:'Phases then come from restingShare alone.',effect:'Turn growth cycles on to see hairs change phase.',evidence:'assumption'},
 {id:'root-ready',where:'settlePhase',what:'Hairs ready to fall are a random part of the resting ones: readyShare over restingShare. A paused hair counts as resting. The clock of locs made of their own hairs knows this state, so there nothing is drawn by chance.',why:'The older cycle model does not know this state.',effect:'With older locs it is random which hairs come out easily.',evidence:'assumption'},
 {id:'root-hold-place',where:'drawRoots',what:'Hold does not depend on region, depth, bend or width of the root.',why:'No source gives such a link in numbers (05).',effect:'Deep, bent roots may hold better than shown.',evidence:'assumption'},
 {id:'root-width-shape',where:'drawRoots',what:'Long and short side of a hair vary together: the ratio of the two varies by 13 %. There are no fine hairs under 30 um.',why:'Published ratios run from 1.4 to 2.24 (04-S02 to S07). About 10 % of real scalp hairs are fine (04-S12 to S20), the engine draws none.',effect:'Fewer thin, weak hairs than on a real scalp.',evidence:'assumption'},
 {id:'root-person',where:'drawRoots',what:'`holdFactor` contains one factor for the whole head, drawn from the seed.',why:'holdPersonSpread describes it.',effect:'The middle hold of another head differs from holdGrowing by about 10 %. The usual head (seed 2026) was made a middle person, factor 1.00. `person` in the records gives the factor.',evidence:'derived'},
 {id:'root-steps',where:'depthOf, folliclePath',what:'A root is added up in 48 straight steps.',why:'Speed.',effect:'Below 0.001 mm.',evidence:'derived'}
]

const usual=defaults(),radians=PI/180,fixed=Object.fromEntries(Object.entries(evidence).filter(([,x])=>!x.setting).map(([key,x])=>[key,x.value]))
const steps=48
/** One number per trait, so that no two traits of a hair share a random draw.
 * @returns {object} trait: whole number [none]
 * @equation none, any different numbers would do
 * @source free choice; `person` was picked so that seed 2026 is a person with a middle hold
 * @limits root-person
 */
const salt={strip:0x11a7,along:0x23b9,across:0x35c3,size:0x47d1,repair:0x59e5,row:0x6bf7,turned:0x7d03,gap:0x8f11,clumpTurn:0x9123,hairTurn:0xa335,hook:0xb547,exit:0xc759,
 depth:0xd96b,clumpWay:0xeb7d,hairWay:0xfd8f,person:0x1113b,hold:0x121b3,width:0x133c5,shape:0x145d7,phase:0x157e9,ready:0x169fb,club:0x17c0d,shrink:0x18e1f,weak:0x1a031,holes:0x1b243}

/** Draw from the bell curve that belongs to one trait of one hair.
 * @param {number} seed - seed of the head [none]
 * @param {number} key - number of the hair or group on the head [none]
 * @param {number} trait - one of the numbers in `salt` [none]
 * @returns {number} draw with mean 0 and SD 1 [none]
 * @equation z = inverse normal(uniform draw)
 * @source `uniform` in lab/cycles.js
 * @limits draws reach at most 6.3 SD, because the smallest uniform draw is 2^-33
 */
const bell=(seed,key,trait)=>normalQuantile(uniform(seed,key,trait)+2**-33)

// ---------------------------------------------------------------- 1. groups on the whole head

const shellColumns=135,shellRows=167,coarse=2
let density=null

/** Hair groups per cm2 on a grid over the head map, at the usual unitDensity.
 * @returns {Float64Array} values every 0.04 rad, row by row [per cm2]
 * @equation none, reads `layoutAt`
 * @source 04-layout, table a, column units
 * @limits see limits: root-density-grid
 */
function densityGrid(){
 if(density)return density
 const wide=(shellColumns-1)/coarse+1,high=(shellRows-1)/coarse+1
 density=new Float64Array(wide*high)
 for(let j=0;j<high;j++)for(let i=0;i<wide;i++)density[j*wide+i]=layoutAt(-1.34+.02*coarse*i,-1.12+.02*coarse*j,usual).units
 return density
}

/** Point of the scalp of a head with its own width and depth.
 * @param {number} u - place from side to side [rad]
 * @param {number} v - place from front to back [rad]
 * @param {number} width - factor on the width of the head [ratio]
 * @param {number} depth - factor on the length of the head [ratio]
 * @param {number[]} out - receives x, y, z [mm]
 * @returns {number[]} the point [mm]
 * @equation x' = width x, y' = 8 + depth (y - 8)
 * @source `coord` in lab/groom.js
 * @limits none
 */
function sizedPoint(u,v,width,depth,out){
 scalpPoint(u,v,out)
 out[0]*=width
 out[1]=8+(out[1]-8)*depth
 return out
}

/** How groups are spread.
 * @returns {number} shake: how far a group is moved off the first pattern [share of the spacing]; apart: two groups nearer than this push each other [share of 1/sqrt(density)]; rounds: how often [none]
 * @equation none, tuned on this head so that the smallest distance reaches 0.81/sqrt(density)
 * @source own test over 6 seeds: smallest distance 0.91 to 0.95 mm at 78 per cm2, target 0.917 (04-layout b)
 * @limits see limits: root-spacing
 */
const shake=1.1,apart=.89,rounds=24
const fields=new Map()

/** Places all hair groups of a head.
 * @param {object} options - the head, may be left out [none]
 * @param {number} options.seed - seed of the head [none]
 * @param {number} options.unitDensity - hair groups at the back of the head, setting of evidence.js [per cm2]
 * @param {number} options.width - factor on the width of the head [ratio]
 * @param {number} options.depth - factor on the length of the head [ratio]
 * @returns {object} {count, u, v, column, starts, columns, smallest}: places sorted by columns of u [rad], first group of each column, smallest distance between two groups [mm]
 * @equation one group per unit of the integral of density x area along strips of width 0.93/sqrt(density), shaken, then 24 rounds in which every pair nearer than 0.89/sqrt(density) moves apart by the missing distance
 * @source 04-layout (b): smallest distance 0.81/sqrt(density); 04-U23, U25: neighbours 1.0 to 1.4 mm apart
 * @limits see limits: root-spacing, root-density-grid, root-map-edge
 */
export function unitField({seed=2026,unitDensity=usual.unitDensity,width=1,depth=1}={}){
 const name=[seed,unitDensity,width,depth].join()
 const known=fields.get(name)
 if(known)return known
 const grid=densityGrid(),wide=(shellColumns-1)/coarse+1,scale=unitDensity/evidence.unitDensity.value/100
 const spacing=1/sqrt(unitDensity/100),radius=87*(width+1)/2,strips=round(2.68*radius/(.9306*spacing)),du=2.68/strips
 const p=[0,0,0],q=[0,0,0],e=[0,0,0],f=[0,0,0]
 /** Expected number of groups on a strip, per radian from front to back.
  * @param {number} u - middle of the strip [rad]
  * @param {number} v - place from front to back [rad]
  * @returns {number} groups per radian of v [1/rad]
  * @equation density x area of the skin per rad2 x width of the strip; area from differences over 0.002 rad
  * @source density: `densityGrid`; area: `sizedPoint`
  * @limits root-density-grid
  */
 const perRadian=(u,v)=>{
  const h=1e-3
  sizedPoint(u+h,v,width,depth,p);sizedPoint(u-h,v,width,depth,q);sizedPoint(u,v+h,width,depth,e);sizedPoint(u,v-h,width,depth,f)
  const ax=p[0]-q[0],ay=p[1]-q[1],az=p[2]-q[2],bx=e[0]-f[0],by=e[1]-f[1],bz=e[2]-f[2]
  const area=hypot(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx)/(4*h*h)
  const x=min((u+1.34)/(.02*coarse),wide-1-1e-9),y=min((v+1.12)/(.02*coarse),grid.length/wide-1-1e-9),i=floor(x),j=floor(y),r=x-i,t=y-j,k=j*wide+i // not a limit: stays inside the grid
  return ((1-t)*((1-r)*grid[k]+r*grid[k+1])+t*((1-r)*grid[k+wide]+r*grid[k+wide+1]))*scale*area*du
 }
 const us=[],vs=[],rows=(shellRows-1)/coarse,dv=3.32/rows
 for(let s=0,id=0;s<strips;s++){
  const u=-1.34+(s+.5)*du,start=uniform(seed,s,salt.strip)
  let sum=0,next=start,last=perRadian(u,-1.12+1e-3)
  for(let j=0;j<rows;j++){
   const now=perRadian(u,-1.12+(j+1)*dv-(j===rows-1?1e-3:0)),part=dv*(last+now)/2
   while(next<sum+part){
    // Shake along the strip by up to 0.7 of the spacing, and across it by up to 0.7 of its width.
    us.push(u+shake*du*(uniform(seed,id,salt.across)-.5))
    vs.push(-1.12+(j+(next-sum)/part)*dv+shake*(uniform(seed,id,salt.along)-.5)*dv/part)
    next++;id++
   }
   sum+=part;last=now
  }
 }
 const n=us.length,u=Float64Array.from(us),v=Float64Array.from(vs),place=new Float64Array(3*n),move=new Float64Array(3*n),listed=new Float64Array(3*n).fill(Infinity)
 const reach=apart*spacing,spare=.35*spacing,look=reach+spare,least=68*min(1,width,depth),columns=floor(2.68*least/look),cells=new Int32Array(n),order=new Int32Array(n)
 // Cells are at least `look` wide in mm, so all neighbours lie in the 3 x 3 cells around.
 const cellV=new Float64Array(columns),firstCell=new Int32Array(columns+1)
 for(let c=0;c<columns;c++){
  const edge=max(Math.abs(-1.34+c*2.68/columns),Math.abs(-1.34+(c+1)*2.68/columns)),high=max(1,floor(3.32*least*cos(edge)/look)) // not a limit: at least one cell
  cellV[c]=high/3.32;firstCell[c+1]=firstCell[c]+high
 }
 const starts=new Int32Array(firstCell[columns]+1)
 let pairs=new Int32Array(8*n),pairCount=0
 /** Puts groups that left the map back on its edge and finds where every group is in the room.
  * @returns nothing, fills `place` [mm]
  * @equation none, see `sizedPoint`
  * @source none, bookkeeping
  * @limits root-map-edge
  */
 const locate=()=>{
  for(let i=0;i<n;i++){
   u[i]=min(1.34-1e-9,max(-1.34,u[i]));v[i]=min(2.2-1e-9,max(-1.12,v[i]))
   sizedPoint(u[i],v[i],width,depth,p)
   place[3*i]=p[0];place[3*i+1]=p[1];place[3*i+2]=p[2]
  }
 }
 /** Lists every pair of groups nearer than `look`. The list stays right until a group has moved by half of `spare`.
  * @returns nothing, fills `pairs` and `pairCount` [none]
  * @equation cell = floor(place / cell size); only the 3 x 3 cells around a group are searched
  * @source none, bookkeeping (cell lists)
  * @limits none: cells are at least as wide as `look`, so no pair is missed
  */
 const findPairs=()=>{
  listed.set(place)
  starts.fill(0)
  for(let i=0;i<n;i++){
   const c=floor((u[i]+1.34)*columns/2.68),k=firstCell[c]+floor((v[i]+1.12)*cellV[c])
   cells[i]=k;starts[k+1]++
  }
  for(let k=0;k<firstCell[columns];k++)starts[k+1]+=starts[k]
  const fill=starts.slice()
  for(let i=0;i<n;i++)order[fill[cells[i]]++]=i
  pairCount=0
  for(let i=0;i<n;i++){
   const c=floor((u[i]+1.34)*columns/2.68)
   for(let a=max(0,c-1);a<=min(columns-1,c+1);a++){ // not a limit: the neighbour cells that exist
    const middle=floor((v[i]+1.12)*cellV[a]),high=firstCell[a+1]-firstCell[a]
    for(let k=starts[firstCell[a]+max(0,middle-1)],stop=starts[firstCell[a]+min(high,middle+2)];k<stop;k++){ // not a limit: the neighbour cells that exist
     const j=order[k]
     if(j<=i)continue
     const dx=place[3*i]-place[3*j],dy=place[3*i+1]-place[3*j+1],dz=place[3*i+2]-place[3*j+2]
     if(dx*dx+dy*dy+dz*dz>=look*look)continue
     if(pairCount+2>pairs.length){const more=new Int32Array(2*pairs.length);more.set(pairs);pairs=more}
     pairs[pairCount++]=i;pairs[pairCount++]=j
    }
   }
  }
 }
 let smallest=Infinity
 for(let repeat=0;repeat<=rounds;repeat++){
  locate()
  let gone=0
  for(let i=0;i<3*n;i+=3){
   const far=(place[i]-listed[i])**2+(place[i+1]-listed[i+1])**2+(place[i+2]-listed[i+2])**2
   if(far>gone)gone=far
  }
  if(4*gone>spare*spare)findPairs()
  move.fill(0)
  smallest=Infinity
  for(let k=0;k<pairCount;k+=2){
   const i=3*pairs[k],j=3*pairs[k+1],dx=place[i]-place[j],dy=place[i+1]-place[j+1],dz=place[i+2]-place[j+2],d2=dx*dx+dy*dy+dz*dz
   if(d2<smallest)smallest=d2
   if(d2>=reach*reach)continue
   const d=sqrt(d2),push=(reach-d)/(2*d||1) // not a limit: two groups in the same place are parted by their other neighbours
   move[i]+=push*dx;move[i+1]+=push*dy;move[i+2]+=push*dz;move[j]-=push*dx;move[j+1]-=push*dy;move[j+2]-=push*dz
  }
  if(repeat===rounds)break
  for(let i=0;i<n;i++){
   const px=move[3*i],py=move[3*i+1],pz=move[3*i+2]
   if(px===0&&py===0&&pz===0)continue
   const su=sin(u[i]),cu=cos(u[i]),sv=sin(v[i]),cv=cos(v[i]),r=sqrt((place[3*i]/width)**2+((place[3*i+1]-8)/depth)**2+(place[3*i+2]-53)**2)
   const ax=width*cu,ay=-depth*sv*su,az=-cv*su,by=depth*cv*cu,bz=-sv*cu
   u[i]+=(px*ax+py*ay+pz*az)/(r*(ax*ax+ay*ay+az*az));v[i]+=(py*by+pz*bz)/(r*(by*by+bz*bz))
  }
 }
 smallest=sqrt(smallest)
 // Sort once by columns, so a section finds its groups quickly.
 const field={count:n,u:Float64Array.from(order,i=>u[i]),v:Float64Array.from(order,i=>v[i]),columns,starts:Int32Array.from(firstCell,k=>starts[k]),smallest,spacing}
 if(fields.size>=4)fields.delete(fields.keys().next().value) // not a limit: a store of finished heads, a missing one is made again
 fields.set(name,field)
 return field
}

/** Numbers of the hair groups whose middle lies inside a section.
 * @param {object} field - result of `unitField` [none]
 * @param {number[]} box - middle and size of the section: u, v, width, height [rad]
 * @returns {number[]} group numbers [none]
 * @equation left <= u < right and front <= v < back
 * @source none, bookkeeping
 * @limits none, every group belongs to exactly one section
 */
export function unitsInside(field,box){
 const [x,y,w,h]=box,left=x-Math.abs(w)/2,right=x+Math.abs(w)/2,front=y-h/2,back=y+h/2,found=[]
 const from=max(0,floor((left+1.34)*field.columns/2.68)),to=min(field.columns-1,floor((right+1.34)*field.columns/2.68)) // not a limit: columns that exist
 for(let k=field.starts[from];k<field.starts[to+1];k++)if(field.u[k]>=left&&field.u[k]<right&&field.v[k]>=front&&field.v[k]<back)found.push(k)
 return found
}

// ---------------------------------------------------------------- 2. hairs

/** Hairs of a group from one draw.
 * @param {number} mean - hairs per group at its place, 1 to 5 [hairs]
 * @param {number} draw - even draw of the group, 0 to 1 [none]
 * @returns {number} 1 to 5 [hairs]
 * @equation size = 1 + Binomial(4, (m - 1)/4), m = mean
 * @source 04-layout (b) step 3, fits six counted mixtures within 3.3 points
 * @limits see limits: root-unit-size, hole-size
 */
function drawSize(mean,draw){
 const p=min(1,max(0,(mean-1)/4))
 let size=1
 for(let k=0,chance=(1-p)**4,sum=chance;k<4&&draw>=sum;k++){
  chance=p<1?chance*(4-k)/(k+1)*p/(1-p):Number(k===3) // not a limit: next term of the binomial
  sum+=chance;size++
 }
 return size
}

/** Hairs of a group that nobody has given a number of hairs.
 * @param {object} place - result of `layoutAt` at its middle [none]
 * @param {number} density - holes at that place [per cm2]
 * @param {number} draw - even draw of the group, 0 to 1 [none]
 * @returns {number} 0 to 5 [hairs]
 * @equation mean = 1 + (density/groups - 1) x zone, zone from 0 at the front edge to 1 at 10 mm behind it; with a mean below 1 the group has one hair with that chance
 * @source 04-layout (b) step 3; front edge 04-U39
 * @limits see limits: hole-size, root-front-edge
 */
function groupSize(place,density,draw){
 const zone=min(1,place.edge/fixed.singleZone),mean=1+(density/place.units-1)*zone
 return mean<1?Number(draw<mean):drawSize(mean,draw) // not a limit: chance of a group on a sparse head to have a hair at all
}

const sized=new WeakMap()
/** Hairs of every group of a head, worked out when a group is first asked for.
 * @param {object} field - result of `unitField` [none]
 * @param {number[]} units - group numbers [none]
 * @param {number} density - holes of this head, mean of crown, back and temple [per cm2]
 * @param {object} settings - scalp settings the field was made with [units of evidence.js]
 * @param {number} seed - seed of the head [none]
 * @returns {Int8Array} hairs by group number; -1 where nobody has asked yet [hairs]
 * @equation density of a place = density x share of the place, see `areaAt`
 * @source `areas` in lab/hair/variables.js: Loussouarn et al. 2016, 427 people of African descent
 * @limits see limits: hole-density
 */
function sizesOf(field,units,density,settings,seed){
 let known=sized.get(field)
 if(!known)sized.set(field,known=new Map())
 let sizes=known.get(density)
 if(!sizes){
  if(known.size>=4)known.delete(known.keys().next().value) // not a limit: a store, a missing head is counted again
  known.set(density,sizes=new Int8Array(field.count).fill(-1))
 }
 for(const i of units)if(sizes[i]<0){
  const u=field.u[i],v=field.v[i]
  sizes[i]=groupSize(layoutAt(u,v,settings),density*areaAt(u,v).density,uniform(seed,i,salt.holes))
 }
 return sizes
}

/** Number of holes in a piece of scalp.
 * @param {object} options - the piece and the head [none]
 * @param {number[]} options.box - middle and size of the piece: u, v, width, height [rad]
 * @param {number} options.density - holes of this head, mean of crown, back and temple [per cm2]
 * @param {object} options.settings - scalp settings; missing ones get their default [units of evidence.js]
 * @param {number} options.width - factor on the width of the head [ratio]
 * @param {number} options.depth - factor on the length of the head [ratio]
 * @param {number} options.seed - seed of the head [none]
 * @returns {number} `count` of `holeRecords` for the same piece [hairs]
 * @equation sum of the hairs of all groups whose middle lies in the piece
 * @source `sizesOf`
 * @limits see limits: hole-density, hole-size
 */
export function countHoles({box,density,settings:given=usual,width=1,depth=1,seed=2026}){
 const settings={...usual,...given},field=unitField({seed,unitDensity:settings.unitDensity,width,depth}),units=unitsInside(field,box),sizes=sizesOf(field,units,density,settings,seed)
 let count=0
 for(const i of units)count+=sizes[i]
 return count
}

/** All hair groups of a head with the number of their holes, for a parting that goes by hairs and not by area.
 * @param {object} options - the head, see `countHoles` [none]
 * @param {number} options.density - holes of this head, mean of crown, back and temple [per cm2]
 * @param {object} options.settings - scalp settings; missing ones get their default [units of evidence.js]
 * @param {number} options.width - factor on the width of the head [ratio]
 * @param {number} options.depth - factor on the length of the head [ratio]
 * @param {number} options.seed - seed of the head [none]
 * @returns {object} {u, v, holes}: middle of every group [rad], its holes [hairs], in the order of their numbers
 * @equation none, see `unitField` and `sizesOf`
 * @source `sizesOf`
 * @limits see limits: hole-density, hole-size
 */
export function groupsOf({density,settings:given=usual,width=1,depth=1,seed=2026}){
 const settings={...usual,...given},field=unitField({seed,unitDensity:settings.unitDensity,width,depth})
 return {u:field.u,v:field.v,holes:sizesOf(field,Array.from({length:field.count},(_,i)=>i),density,settings,seed)}
}

/** How many hairs each group of a section gets. The sum is exactly the engine's count.
 * @param {object[]} places - result of `layoutAt` for every group [none]
 * @param {number[]} units - group numbers [none]
 * @param {number} count - hairs of the section [hairs]
 * @param {number} seed - seed of the head [none]
 * @returns {object} {sizes, empty, crowded}: hairs per group, groups without hair, groups with more than 5 [hairs, groups]
 * @equation size = 1 + Binomial(4, (m - 1)/4), m = local mean; then single hairs are added or taken in random order until the sum fits
 * @source 04-layout (b) step 3, fits six counted mixtures within 3.3 points
 * @limits see limits: root-count-fixed, root-unit-size, root-front-edge
 */
export function hairsPerUnit(places,units,count,seed){
 const n=units.length,sizes=new Int32Array(n),zone=new Float64Array(n),share=new Float64Array(n)
 let single=0,weight=0
 for(let i=0;i<n;i++){
  zone[i]=min(1,places[i].edge/fixed.singleZone)
  share[i]=places[i].factor/places[i].units
  single+=1-zone[i];weight+=zone[i]*share[i]
 }
 const usualSize=weight>1e-9?(count-single)/weight:0
 let left=count
 for(let i=0;i<n;i++){
  const size=drawSize(1+(usualSize*share[i]-1)*zone[i],uniform(seed,units[i],salt.size))
  sizes[i]=size;left-=size
 }
 const order=Array.from({length:n},(_,i)=>i).sort((a,b)=>uniform(seed,units[a],salt.repair)-uniform(seed,units[b],salt.repair)||a-b)
 let most=5,least=1,strict=true
 while(left){
  const before=left
  for(const i of order){
   if(!left)break
   if(left>0&&sizes[i]<most&&(zone[i]>=.5||!strict)){sizes[i]++;left--}
   else if(left<0&&sizes[i]>least){sizes[i]--;left++}
  }
  // Nothing fits any more: first use the front edge too, then go beyond 5 hairs or below 1.
  if(left===before){
   if(left>0&&!strict)most++
   if(left<0)least=0
   strict=false
  }
 }
 return {sizes,empty:sizes.reduce((s,x)=>s+(x===0),0),crowded:sizes.reduce((s,x)=>s+(x>5),0)}
}

/** Decides which hair number goes to which group, so that the 4 hairs of a clump stand together where the clump is drawn.
 * @param {number} count - hairs of the section [hairs]
 * @param {Int32Array} sizes - hairs per group [hairs]
 * @param {Float64Array} across - place of each group in the section, -1 to 1 along +u [none]
 * @param {Float64Array} along - place of each group in the section, -1 to 1 along +v [none]
 * @param {number} mirror - -1 when the engine draws the section mirrored, else 1 [none]
 * @param {number} shape - length over width of the section [ratio]
 * @returns {object} {group, member}: group of each hair and its place in the group [none]
 * @equation clump t is drawn near (2 frac(0.618 t + 0.034) - 1, 2 frac(0.414 t + 0.031) - 1)
 * @source `family` in lab/tuft-seed.js, without its small random part
 * @limits see limits: root-clump-match
 */
function handOut(count,sizes,across,along,mirror,shape){
 const clumps=ceil(count/4),bands=max(1,round(sqrt(clumps*shape))),group=new Int32Array(count),member=new Int32Array(count) // not a limit: at least one band
 const homes=Array.from({length:clumps},(_,t)=>[mirror*(2*((t*.618033989+.0335)%1)-1),2*((t*.414213562+.031)%1)-1,t]).sort((a,b)=>a[1]-b[1]||a[2]-b[2])
 const groups=Array.from(sizes,(_,i)=>i).sort((a,b)=>along[a]-along[b]||a-b),hairs=[]
 for(const i of groups)for(let k=0;k<sizes[i];k++)hairs.push([i,k])
 for(let b=0;b<bands;b++){
  const from=round(clumps*b/bands),to=round(clumps*(b+1)/bands)
  const row=homes.slice(from,to).sort((a,b)=>a[0]-b[0]||a[2]-b[2])
  // The last clump may have fewer than 4 hairs, and it can sit in any band.
  let taken=0
  const need=row.map(home=>min(4,count-4*home[2])),start=homes.slice(0,from).reduce((s,home)=>s+min(4,count-4*home[2]),0) // not a limit: a clump has 4 hairs, the last one the rest
  const local=hairs.slice(start,start+need.reduce((s,x)=>s+x,0)).sort((a,b)=>across[a[0]]-across[b[0]]||a[0]-b[0]||a[1]-b[1])
  for(let r=0;r<row.length;r++)for(let k=0;k<need[r];k++){
   const [i,m]=local[taken++],hair=4*row[r][2]+k
   group[hair]=i;member[hair]=m
  }
 }
 return {group,member}
}

/** Main bend of a root, by share of roots.
 * @returns {number[][]} pairs of share and bend [share, deg]
 * @equation straight lines between the percentiles
 * @source 03-P16: percentiles 10, 25, 50, 75, 90 = 28, 49, 76, 114, 121, largest 129; 14 roots in photographs
 * @limits see limits: root-turn-ends
 */
export const turnTable=[[0,14],[.1,28],[.25,49],[.5,76],[.75,114],[.9,121],[1,129]]

/** Hook at the bulb, by share of roots.
 * @returns {number[][]} pairs of share and hook [share, deg]
 * @equation straight lines between the percentiles
 * @source 03-P17: percentiles 10, 25, 50, 75, 90 = 5, 18, 45, 61, 85; 21 bulbs in photographs
 * @limits see limits: root-hook-ends
 */
export const hookTable=[[0,0],[.1,5],[.25,18],[.5,45],[.75,61],[.9,85],[1,101]]

/** How much of the variation the 4 hairs of a clump have in common.
 * @returns {object} {turn, way}: share of the variance of the bend and of the direction [share]
 * @equation turn = 1 - (13.5/35)^2; way = 1 - 0.4^2
 * @source turn: SD 13 to 14 deg inside a group of neighbours, 35 over all roots (03-P16, P21, P22); way: neighbours scatter like the orderly nape, 10 against 25 deg (04, assumption)
 * @limits see limits: root-clump
 */
export const clumpShare={turn:.85,way:.84}

/** Link between bend and hook: roots with a strong bend have a weaker hook.
 * @returns {number} correlation of the two draws [none]
 * @equation chosen so that the bent and the open half of the roots differ by 20 deg of hook
 * @source 03-P21, P22: hook 27 in the strongly bent group, 47 in the open one
 * @limits see limits: root-hook-link
 */
export const hookLink=-.43

/** Link between bend and depth: roots with a strong bend reach a little less deep.
 * @returns {number} correlation of the two draws [none]
 * @equation chosen so that the bent and the open half of the roots differ by about 0.2 mm
 * @source 03-P21, P22: 2.6 mm in the strongly bent group, 2.8 in the open one
 * @limits 13 roots, scale assumed; see limits: root-depth-link
 */
export const depthLink=-.3

/** Shape of the spread of the root depth: a bell curve, cut at the published lowest and highest value.
 * @returns {object} {low, high, shift, widen}: cuts, and what the uncut bell needs so that mean and SD after cutting are still the settings [share of bulbDepthSpread]
 * @equation low = (2.0 - 2.65)/0.36, high = (3.4 - 2.65)/0.36; shift and widen solved for mean 0 and SD 1 after the cut
 * @source 03-M02 for 2.65, 2.0 and 3.4 mm; 03-P20 for SD 0.36 mm
 * @limits see limits: root-depth-range
 */
export const depthBell={low:-1.80556,high:2.08333,shift:-.181182,widen:1.522763}

/** Reads a value from a table of shares.
 * @param {number[][]} table - pairs of share and value [share, deg]
 * @param {number} share - share of roots below the value, 0 to 1 [share]
 * @returns {number} value [deg]
 * @equation straight line between two pairs
 * @source none, bookkeeping
 * @limits none: shares lie between 0 and 1
 */
function readTable(table,share){
 let k=0
 while(k<table.length-2&&table[k+1][0]<share)k++
 const [a,x]=table[k],[b,y]=table[k+1]
 return x+(y-x)*(share-a)/(b-a)
}

/** Bend of a root after the setting `follicleTurn`.
 * @param {number} share - share of roots with a smaller bend [share]
 * @param {number} factor - follicleTurn [ratio]
 * @returns {number} main bend from the opening to the hook [deg]
 * @equation T = factor x table; above 129: 129 + 36 tanh((T - 129)/36)
 * @source 03-P16; the squeeze is an assumption
 * @limits see limits: root-turn-ends
 */
function turnFrom(share,factor){
 const turn=factor*readTable(turnTable,share)
 return turn>129?129+36*tanh((turn-129)/36):turn
}

/** Exit angle of one hair above the skin.
 * @param {number} mean - mean of the place, from regions.js [deg]
 * @param {number} turn - main bend of this root [deg]
 * @param {number} usualTurn - middle bend at this setting [deg]
 * @param {number} scatter - what neighbours with the same bend differ by [deg]
 * @returns {number} exit angle before the caps [deg]
 * @equation E = mean + s (0.39 (usual bend - bend) + scatter), s = min(1, (mean - 5)/30)
 * @source 03-M01: 102 - 0.39 x bend, 13 roots, r = -0.82
 * @limits see limits: root-exit-spread
 */
const exitFrom=(mean,turn,usualTurn,scatter)=>mean+min(1,max(0,(mean-5)/30))*(fixed.exitRuleSlope*(usualTurn-turn)+scatter)

/** Where along a root its bend and its hook lie.
 * @param {number} turn - main bend [deg]
 * @returns {number[]} start and end of the bend, start and end of the hook, as shares of the length [share]
 * @equation mix of shape B (0.20, 0.82, 0.88, 1) at 46 deg and shape A (0, 0.75, 0.80, 0.96) at 98 deg
 * @source 03-follicle, "One growing follicle as a curve"
 * @limits see limits: root-two-shapes
 */
export function bowOf(turn){
 const t=min(1,max(0,(turn-46)/52))
 return [.2-.2*t,.82-.07*t,.88-.08*t,1-.04*t]
}

/** Direction of a root at a place along it.
 * @param {number} at - distance from the opening over the full length [share]
 * @param {number} angle - exit angle [deg]
 * @param {number} turn - main bend [deg]
 * @param {number} hook - backward hook [deg]
 * @param {number[]} bow - result of `bowOf` [share]
 * @returns {number} angle from the skin plane, inwards: 90 is straight down [deg]
 * @equation angle = E + T f - H h; f straight from a to b, h = t^2 (3 - 2t) from c to d
 * @source 03-follicle, "Formula for any follicle", within 0.04 mm of both drawn shapes
 * @limits one plane, see limits: root-flat-bow
 */
export function angleAt(at,angle,turn,hook,bow){
 const f=min(1,max(0,(at-bow[0])/(bow[1]-bow[0]))),t=min(1,max(0,(at-bow[2])/(bow[3]-bow[2])))
 return angle+turn*f-hook*t*t*(3-2*t)
}

/** Depth reached by a root of length 1.
 * @param {number} angle - exit angle [deg]
 * @param {number} turn - main bend [deg]
 * @param {number} hook - backward hook [deg]
 * @param {number[]} bow - result of `bowOf` [share]
 * @returns {number} depth over length [ratio]
 * @equation sum of sin(angle) over 48 equal steps
 * @source 03-follicle, "Formula for any follicle"
 * @limits see limits: root-steps
 */
function depthOf(angle,turn,hook,bow){
 let sum=0
 for(let k=0;k<steps;k++)sum+=sin(angleAt((k+.5)/steps,angle,turn,hook,bow)*radians)
 return sum/steps
}

/** Distance along a root at which it reaches a depth.
 * @param {number} depth - wanted depth [mm]
 * @param {number} full - length of the same root while it grows [mm]
 * @param {number} angle - exit angle [deg]
 * @param {number} turn - main bend [deg]
 * @param {number} hook - hook that is left [deg]
 * @param {number[]} bow - result of `bowOf` [share]
 * @returns {number} distance from the opening [mm]
 * @equation sum of sin(angle) ds = depth
 * @source 03-follicle, "One resting follicle": same path, cut at the depth of the club
 * @limits see limits: root-steps, root-resting-shape; a root that never gets that deep keeps its full length
 */
function lengthAt(depth,full,angle,turn,hook,bow){
 let sum=0
 for(let k=0;k<steps;k++){
  const step=sin(angleAt((k+.5)/steps,angle,turn,hook,bow)*radians)*full/steps
  if(sum+step>=depth)return (k+(depth-sum)/step)*full/steps
  sum+=step
 }
 return full
}

/** Growth phase of a hair as a number.
 * @param {string|number|object|null} told - phase from the cycle model: 'anagen', 'catagen', 'telogen', 'paused', 0 to 3, an object {phase, settled} with one of these, or nothing; `settled` says that the model knows which hairs are ready to fall, so that nothing is drawn by chance [none]
 * @param {object} settings - restingShare, readyShare [%]
 * @param {number} seed - seed of the head [none]
 * @param {number} key - number of the hair on the head [none]
 * @returns {number} 0 growing, 1 shrinking, 2 resting, 3 ready to fall [none]
 * @equation without a cycle: ready below readyShare, shrinking the next 1 %, resting up to restingShare
 * @source 04-G01 resting share, 05-80 ready share; shrinking 2 weeks of 4 years (04-G09)
 * @limits see limits: root-still-phase, root-ready, root-shrinking
 */
function settlePhase(told,settings,seed,key){
 const word=told!==null&&typeof told==='object'?told.phase:told
 if(word===undefined||word===null){
  const draw=100*uniform(seed,key,salt.phase)
  return draw<settings.readyShare?3:draw<min(settings.restingShare,settings.readyShare+1)?1:draw<settings.restingShare?2:0
 }
 const number=typeof word==='number'?word:{anagen:0,catagen:1,telogen:2,paused:2}[word]
 if(!(number>=0&&number<=3))throw RangeError('Unknown growth phase: '+word)
 return number===2&&!told.settled&&uniform(seed,key,salt.ready)*settings.restingShare<settings.readyShare?3:number
}

/** Length of a section over its width, on the skin.
 * @param {number[]} box - middle and size of the section: u, v, width, height [rad]
 * @param {number} width - factor on the width of the head [ratio]
 * @param {number} depth - factor on the length of the head [ratio]
 * @returns {number} length from front to back over width from side to side [ratio]
 * @equation distance between the middles of the front and back edge / distance between the middles of the side edges
 * @source `sizedPoint`
 * @limits none
 */
function shapeOf(box,width,depth){
 const [u,v,w,h]=box,back=sizedPoint(u,v+.5*h,width,depth,[0,0,0]),front=sizedPoint(u,v-.5*h,width,depth,[0,0,0])
 const right=sizedPoint(u+.5*w,v,width,depth,[0,0,0]),left=sizedPoint(u-.5*w,v,width,depth,[0,0,0])
 return hypot(back[0]-front[0],back[1]-front[1],back[2]-front[2])/hypot(right[0]-left[0],right[1]-left[1],right[2]-left[2])
}

/** What all hairs of one group share: the skin there, the row they stand in and their distances.
 * @param {object} place - result of `layoutAt` [none]
 * @param {number} u - middle of the group from side to side [rad]
 * @param {number} v - middle of the group from front to back [rad]
 * @param {number} hairs - hairs of the group [hairs]
 * @param {number} key - number of the group on the head [none]
 * @param {number} hairWide - long side of a hair, a setting [um]
 * @param {number} width - factor on the width of the head [ratio]
 * @param {number} depth - factor on the length of the head [ratio]
 * @param {number} seed - seed of the head [none]
 * @returns {object} {normal, flow, u, v, gaps, middle, stepU, stepV}: skin direction and hair direction [none], place [rad], distance of each hair from the first [mm], middle of the row [mm], change of u and v along the row [rad/mm]
 * @equation distance between neighbours = low + (high - low) x draw; stepU, stepV solve stepU dP/du + stepV dP/dv = row on the skin
 * @source 04-U26 distances, 04-U37 share of rows across the flow
 * @limits root-row
 */
function rowOf(place,u,v,hairs,key,hairWide,width,depth,seed){
 const [x,y,z]=place.normal,scale=1/hypot(x/width,y/depth,z),normal=[x/width*scale,y/depth*scale,z*scale],p=[0,0,0],q=[0,0,0],h=1e-3
 const [a,b,c]=place.flow,long=1/hypot(a*width,b*depth,c),flow=[a*width*long,b*depth*long,c*long]
 sizedPoint(u+h,v,width,depth,p);sizedPoint(u-h,v,width,depth,q)
 const du=p.map((s,k)=>(s-q[k])/(2*h))
 sizedPoint(u,v+h,width,depth,p);sizedPoint(u,v-h,width,depth,q)
 const dv=p.map((s,k)=>(s-q[k])/(2*h)),row=turnAbout(flow,normal,uniform(seed,key,salt.row)<fixed.rowAcross?PI/2:PI*uniform(seed,key,salt.turned))
 const low=max(fixed.pairGapLow,hairWide/1000),gaps=[0]
 for(let k=1;k<hairs;k++)gaps.push(gaps[k-1]+low+(max(low,fixed.pairGapHigh)-low)*uniform(seed,key*64+k,salt.gap))
 const middle=gaps[gaps.length-1]/2,uu=du[0]*du[0]+du[1]*du[1]+du[2]*du[2],vv=dv[0]*dv[0]+dv[1]*dv[1]+dv[2]*dv[2],uv=du[0]*dv[0]+du[1]*dv[1]+du[2]*dv[2]
 const ru=row[0]*du[0]+row[1]*du[1]+row[2]*du[2],rv=row[0]*dv[0]+row[1]*dv[1]+row[2]*dv[2],det=uu*vv-uv*uv
 return {normal,flow,u,v,gaps,middle,stepU:(ru*vv-rv*uv)/det,stepV:(rv*uu-ru*uv)/det}
}

/** All roots of one section, one entry per hair in the engine's order (hair = clump x 4 + k).
 * @param {object} options - the section and the head [none]
 * @param {object} options.slot - section of the engine; only `box` is read: middle and size in u and v [rad]
 * @param {number} options.count - hairs of the section, fixed by the engine [hairs]
 * @param {object} options.settings - scalp settings; missing ones get their default [units of evidence.js]
 * @param {number} options.width - factor on the width of the head [ratio]
 * @param {number} options.depth - factor on the length of the head [ratio]
 * @param {number} options.seed - seed of the head, the same for all its sections [none]
 * @param {number} options.day - day that is handed to `phaseOf` [days]
 * @param {Function|null} options.phaseOf - (hair, day) gives the phase from the cycle model, see `told` in settlePhase; without it the share of resting hairs decides [none]
 * @param {boolean} options.refine - true adds the small skin correction that the engine uses with `coherentRoots` [none]
 * @returns {object} typed arrays: u, v (opening) [rad]; position, normal, exit, bend: 3 per hair [mm, none, none, none]; unit, clump, phase [none]; turn, angle, hook [deg]; depth, length, fullLength [mm]; rootLength, a second name of length [mm]; wide, thin [um]; holdFactor [ratio]; weak: even draw 0 to 1 that places the weak spots [share]. And single values: count, units (groups used), person [ratio], empty, crowded, lone, capped {flat, steep, level, hooked, long}: hairs changed by each cap
 * @equation exit = cos E x bend + sin E x normal; hold factor = exp(person SD x z) x exp(hair SD x z)
 * @source PLAN section 5; shape 03-follicle; groups and directions 04-layout; hold 05-12
 * @limits see the whole list `limits`
 */
export function rootRecords({slot,count,settings:given=usual,width=1,depth=1,seed=2026,day=0,phaseOf=null,refine=false}){
 const settings={...usual,...given},field=unitField({seed,unitDensity:settings.unitDensity,width,depth}),box=slot.box
 let units=unitsInside(field,box),lone=false
 if(!units.length){units=[-1];lone=true}
 // A section too small to hold a group gets one in its middle.
 const unitU=units.map(i=>i<0?box[0]:field.u[i]),unitV=units.map(i=>i<0?box[1]:field.v[i])
 const n=units.length,places=units.map((_,i)=>layoutAt(unitU[i],unitV[i],settings)),{sizes,empty,crowded}=hairsPerUnit(places,units,count,seed)
 const across=Float64Array.from(unitU,u=>(u-box[0])/Math.abs(box[2])*2),along=Float64Array.from(unitV,v=>(v-box[1])/box[3]*2)
 const {group,member}=handOut(count,sizes,across,along,Math.sign(box[2])||1,shapeOf(box,width,depth)),clump=new Int32Array(count),shared=new Int32Array(count) // not a limit: a section without width does not exist
 for(let hair=0;hair<count;hair++){
  const lead=4*floor(hair/4)
  clump[hair]=lead/4;shared[hair]=units[group[lead]]*64+member[lead]
 }
 return drawRoots({units,unitU,unitV,places,sizes},{group,member,clump,shared},{settings,width,depth,seed,day,phaseOf,refine},{empty,crowded,lone})
}

/** All holes of a piece of scalp, each with the root that belongs to it. A hole is the same in every piece that contains it.
 * @param {object} options - the piece and the head [none]
 * @param {object} options.slot - the piece; only `box` is read: middle and size in u and v [rad]
 * @param {number} options.density - holes of this head, mean of crown, back and temple, with those that are empty at the moment [per cm2]
 * @param {object} options.settings - scalp settings; missing ones get their default [units of evidence.js]
 * @param {number} options.width - factor on the width of the head [ratio]
 * @param {number} options.depth - factor on the length of the head [ratio]
 * @param {number} options.seed - seed of the head, the same for all its pieces [none]
 * @param {number} options.day - day that is handed to `phaseOf` [days]
 * @param {Function|null} options.phaseOf - (hair, day) gives the phase from the cycle model, see `told` in settlePhase; without it the share of resting hairs decides [none]
 * @param {boolean} options.refine - true adds the small skin correction that the engine uses with `coherentRoots` [none]
 * @returns {object} the same arrays as `rootRecords`; `count` is a result; `hole` is the number of each hole on the head: group x 64 + place in the group [none]
 * @equation holes = all hairs of all groups whose middle lies in the piece, group after group
 * @source `sizesOf`, `drawRoots`
 * @limits see limits: hole-density, hole-size, hole-clump, root-row; a piece without any group has no hair
 */
export function holeRecords({slot,density,settings:given=usual,width=1,depth=1,seed=2026,day=0,phaseOf=null,refine=false}){
 const settings={...usual,...given},field=unitField({seed,unitDensity:settings.unitDensity,width,depth}),inside=unitsInside(field,slot.box),all=sizesOf(field,inside,density,settings,seed)
 const units=inside.filter(i=>all[i]>0),unitU=units.map(i=>field.u[i]),unitV=units.map(i=>field.v[i]),places=units.map((_,i)=>layoutAt(unitU[i],unitV[i],settings)),sizes=Int32Array.from(units,i=>all[i])
 const count=sizes.reduce((s,x)=>s+x,0),group=new Int32Array(count),member=new Int32Array(count),shared=new Int32Array(count)
 for(let g=0,hair=0;g<units.length;g++)for(let k=0;k<sizes[g];k++,hair++){group[hair]=g;member[hair]=k;shared[hair]=units[g]*64}
 return drawRoots({units,unitU,unitV,places,sizes},{group,member,clump:group,shared},{settings,width,depth,seed,day,phaseOf,refine},{empty:inside.length-units.length,crowded:0,lone:false})
}

/** Draws every root of a piece, once it is known which group it stands in.
 * @param {object} groups - every group of the piece [none]
 * @param {number[]} groups.units - its number on the head [none]
 * @param {number[]} groups.unitU - its middle from side to side [rad]
 * @param {number[]} groups.unitV - its middle from front to back [rad]
 * @param {object[]} groups.places - result of `layoutAt` there [none]
 * @param {Int32Array} groups.sizes - its hairs [hairs]
 * @param {object} hairs - every hair of the piece [none]
 * @param {Int32Array} hairs.group - its group, counted in this piece [none]
 * @param {Int32Array} hairs.member - its place in the group [none]
 * @param {Int32Array} hairs.clump - bundle it belongs to, counted in this piece [none]
 * @param {Int32Array} hairs.shared - number whose draws it has in common with its bundle [none]
 * @param {object} options - the head and the day [none]
 * @param {object} options.settings - every scalp setting [units of evidence.js]
 * @param {number} options.width - factor on the width of the head [ratio]
 * @param {number} options.depth - factor on the length of the head [ratio]
 * @param {number} options.seed - seed of the head [none]
 * @param {number} options.day - day that is handed to `phaseOf` [days]
 * @param {Function|null} options.phaseOf - (hair, day) gives the phase from the cycle model, or null [none]
 * @param {boolean} options.refine - true adds the small skin correction [none]
 * @param {object} told - what is only handed on [none]
 * @param {number} told.empty - how many groups have no hair [none]
 * @param {number} told.crowded - how many groups have more than 5 hairs [none]
 * @param {boolean} told.lone - true when the piece had no group of its own [none]
 * @returns {object} see `rootRecords`
 * @equation exit = cos E x bend + sin E x normal; hold factor = exp(person SD x z) x exp(hair SD x z)
 * @source PLAN section 5; shape 03-follicle; groups and directions 04-layout; hold 05-12
 * @limits see the whole list `limits`
 */
function drawRoots({units,unitU,unitV,places,sizes},{group,member,clump,shared:bundle},{settings,width,depth,seed,day,phaseOf,refine},{empty,crowded,lone}){
 const count=group.length,n=units.length,p=[0,0,0]
 const out={count,units:n,u:new Float64Array(count),v:new Float64Array(count),position:new Float64Array(3*count),normal:new Float32Array(3*count),exit:new Float32Array(3*count),bend:new Float32Array(3*count),
  unit:new Int32Array(count),hole:new Int32Array(count),clump,turn:new Float32Array(count),angle:new Float32Array(count),hook:new Float32Array(count),depth:new Float32Array(count),length:new Float32Array(count),
  fullLength:new Float32Array(count),wide:new Float32Array(count),thin:new Float32Array(count),holdFactor:new Float32Array(count),phase:new Uint8Array(count),weak:new Float64Array(count),
  person:exp(settings.holdPersonSpread*bell(seed,0,salt.person)),empty,crowded,lone,capped:{flat:0,steep:0,level:0,hooked:0,long:0}}
 out.rootLength=out.length // the same list under the name that the hair law reads
 const shared=places.map((place,i)=>rowOf(place,unitU[i],unitV[i],sizes[i],units[i],settings.hairWide,width,depth,seed))
 const usualTurn=turnFrom(.5,settings.follicleTurn),shallow=normalShare((depthBell.low-depthBell.shift)/depthBell.widen),deep=normalShare((depthBell.high-depthBell.shift)/depthBell.widen)
 const clubLow=normalShare((1-fixed.clubDepth)/.12),clubHigh=normalShare((1.7-fixed.clubDepth)/.12)
 for(let hair=0;hair<count;hair++){
  const g=group[hair],home=shared[g],place=places[g],key=units[g]*64+member[hair],common=bundle[hair]
  const shift=home.gaps[member[hair]]-home.middle,u=home.u+shift*home.stepU,v=home.v+shift*home.stepV
  sizedPoint(u,v,width,depth,p)
  if(refine){
   const more=surfaceGuard(u,v)
   p[0]+=width*more*sin(u);p[1]+=depth*more*sin(v)*cos(u);p[2]+=more*cos(v)*cos(u)
  }
  const bent=sqrt(clumpShare.turn)*bell(seed,common,salt.clumpTurn)+sqrt(1-clumpShare.turn)*bell(seed,key,salt.hairTurn),turn=turnFrom(normalShare(bent),settings.follicleTurn)
  let hook=settings.bulbHook*readTable(hookTable,normalShare(hookLink*bent+sqrt(1-hookLink**2)*bell(seed,key,salt.hook)))
  let angle=exitFrom(place.exit,turn,usualTurn,place.exitScatter*bell(seed,key,salt.exit))
  if(angle<5){angle=5;out.capped.flat++}
  if(angle>120){angle=120;out.capped.steep++}
  if(angle+turn>179.9){angle=179.9-turn;out.capped.level++}
  if(hook>angle+turn-10){hook=max(0,angle+turn-10);out.capped.hooked++}
  let grown=settings.bulbDepth+settings.bulbDepthSpread*(depthBell.shift+depthBell.widen*normalQuantile(shallow+(deep-shallow)*normalShare(depthLink*bent+sqrt(1-depthLink**2)*bell(seed,key,salt.depth))))
  const bow=bowOf(turn),slant=depthOf(angle,turn,hook,bow),phase=settlePhase(phaseOf?phaseOf(hair,day):null,settings,seed,key)
  let full=grown/slant
  if(full>7.1){full=7.1;grown=full*slant;out.capped.long++}
  let deepest=grown,length=full,left=hook
  if(phase){
   const club=fixed.clubDepth+.12*normalQuantile(clubLow+(clubHigh-clubLow)*uniform(seed,key,salt.club)),passed=phase===1?uniform(seed,key,salt.shrink):1
   left=hook*(1-passed)
   deepest=grown+(min(club,grown)-grown)*passed // not a limit: a very shallow root does not get deeper when it rests
   length=lengthAt(deepest,full,angle,turn,left,bow)
  }
  const way=place.directionScatter*radians*(sqrt(clumpShare.way)*bell(seed,common,salt.clumpWay)+sqrt(1-clumpShare.way)*bell(seed,key,salt.hairWay)),bend=turnAbout(home.flow,home.normal,way)
  const c=cos(angle*radians),s=sin(angle*radians),thick=bell(seed,key,salt.width),oval=bell(seed,key,salt.shape)
  out.u[hair]=u;out.v[hair]=v
  for(let k=0;k<3;k++){
   out.position[3*hair+k]=p[k];out.normal[3*hair+k]=home.normal[k];out.bend[3*hair+k]=bend[k]
   out.exit[3*hair+k]=c*bend[k]+s*home.normal[k]
  }
  out.unit[hair]=units[g];out.hole[hair]=key
  out.turn[hair]=turn;out.angle[hair]=angle;out.hook[hair]=left
  out.depth[hair]=deepest;out.length[hair]=length;out.fullLength[hair]=full
  out.wide[hair]=settings.hairWide*exp(settings.hairSpread*(sqrt(.8)*thick+sqrt(.2)*oval))
  out.thin[hair]=settings.hairThin*exp(settings.hairSpread*(sqrt(.8)*thick-sqrt(.2)*oval))
  out.holdFactor[hair]=out.person*exp(settings.holdHairSpread*bell(seed,key,salt.hold))
  out.phase[hair]=phase
  out.weak[hair]=uniform(seed,key,salt.weak)
 }
 return out
}

// ---------------------------------------------------------------- 3. one root as a curve

/** One root as a curve below the skin, from the opening to the bulb or club.
 * @param {object} records - result of `rootRecords` [none]
 * @param {number} k - hair number in the section [none]
 * @param {object} options - how fine, may be left out [none]
 * @param {number} options.steps - number of straight pieces, 48 by default [none]
 * @returns {object} {points, arc, side, below, angle, resting}: 3 numbers per point in head axes [mm], distance along the root [mm], shift towards the side where the free hair leans [mm], depth [mm], direction [deg], true for a club
 * @equation side += -cos(angle) ds, depth += sin(angle) ds, point = opening + side x bend - depth x normal
 * @source 03-follicle, shapes A and B; resting: the same path without hook, cut at 1.2 mm
 * @limits see limits: root-flat-bow, root-resting-shape, root-steps; the skin counts as flat over the width of a root
 */
export function folliclePath(records,k,{steps:pieces=steps}={}){
 const angle=records.angle[k],turn=records.turn[k],hook=records.hook[k],bow=bowOf(turn),length=records.length[k],full=records.fullLength[k],ds=length/pieces
 const points=new Float64Array(3*(pieces+1)),arc=new Float64Array(pieces+1),side=new Float64Array(pieces+1),below=new Float64Array(pieces+1),turns=new Float64Array(pieces+1)
 for(let i=0;i<=pieces;i++){
  if(i){
   const middle=angleAt((i-.5)*ds/full,angle,turn,hook,bow)*radians
   arc[i]=i*ds;side[i]=side[i-1]-cos(middle)*ds;below[i]=below[i-1]+sin(middle)*ds
  }
  turns[i]=angleAt(i*ds/full,angle,turn,hook,bow)
  for(let axis=0;axis<3;axis++)points[3*i+axis]=records.position[3*k+axis]+side[i]*records.bend[3*k+axis]-below[i]*records.normal[3*k+axis]
 }
 return {points,arc,side,below,angle:turns,resting:records.phase[k]>=2}
}
