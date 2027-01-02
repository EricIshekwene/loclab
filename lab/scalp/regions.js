// Where every part of the scalp lies on this head, and what it is like there.
//
// Two maps, because the studies used two sets of places:
//  tissue map  7 regions for the thickness of each layer (research note 01) and 8 pressing sites (note 09)
//  layout map  11 regions for hairs per area, exit angle and direction (note 04)
// Each region has anchor lines on the head. Every point belongs a little to every
// region, and the nearest line counts most, so no value jumps at a border.
//
// Which way is front? The head map leaves the face free: at v = -1.12 it ends 40 mm
// above the middle of the head, at v = 2.2 it runs down to the neck. The nose tip of
// mint.glb is its most forward point, (1.5, -105, 3). So the face looks along -y.
// With z up, the wearer's left is +x and the wearer's right is -x. Careful: hair
// sections whose name starts with L lie at x < 0, on the wearer's RIGHT.
//
// Lengths in mm, places (u, v) in radians, angles in degrees.
import {shell} from '../head-data.js'
import {headRadii} from './head-radii.js'
import {defaults,evidence,layerTable,layoutTable,pressTable} from './evidence.js'
const {PI,abs,atan2,cos,exp,floor,hypot,max,min,round,sign,sin,sqrt}=Math

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'region-anchors',where:'tissueRegions, pressSites, layoutRegions, anchorLines',what:'The middle of each region was placed on this head from words such as "a third of the way back" or "above the ear".',
  why:'The studies describe their places in words. None gives coordinates.',effect:'A border between two regions can lie about 15 mm from where the study had it.',evidence:'assumption'},
 {id:'region-blend',where:'shareOut',what:'Thickness changes over about 22 mm between two regions, hair density and direction over 15 mm. The abrupt turn of the hairs between front corner and temple point is spread out too.',
  why:'Nobody measured how wide the change is, except that this one turn is described as abrupt (04-R05, R06).',effect:'Too soft at the temple point. Values between two anchors are a mix, not a reading.',evidence:'assumption'},
 {id:'region-straight-distance',where:'lineDistance',what:'The distance to a region is measured straight through the head, not along the skin.',
  why:'It is exact enough and fast.',effect:'2 % too short at 60 mm, more beyond, where the region no longer counts.',evidence:'derived'},
 {id:'region-symmetry',where:'tissueAt, layoutAt',what:'Left and right are the same, except for the whorl and the lean of the front hairline.',
  why:'The tables hold no left and right values.',effect:'No natural difference between the sides.',evidence:'assumption'},
 {id:'region-tables',where:'tissueAt, layoutAt',what:'Many cells of the tables were never measured in that region. Each cell says measured, derived or assumption.',
  why:'Skin, galea and loose layer were measured at a few places. Exit angles were measured at the back of the head only, in people without coiled hair.',effect:'Differences between regions are least sure for the exit angle.',evidence:'assumption'},
 {id:'region-map-edge',where:'scalpPoint, scalpNormal',what:'The map of the scalp with hair ends at the hairline. A place outside it takes the values of the nearest place on its edge.',
  why:'Hairs and locs only stand on this map. Their directions were drawn with it.',effect:'None on the skin: what moves asks `headPoint`, which goes on over the whole head.',evidence:'derived'},
 {id:'region-beyond-map',where:'headPoint, outerRadius',what:'Outside the map of the scalp the head is known every 2.3 degrees (about 3.5 mm), and only the first surface along a ray from the middle of the head. Ears are taken off: a thin plate lies under them. Further out than 140 mm, below the neck, nothing is known.',
  why:'The skin that glides over the skull goes on over the forehead and behind the ears.',effect:'Lids, nostrils and lips are too coarse, but the scalp is tied down above them. The ear counts as something that sits on the scalp and goes along with it.',evidence:'derived'},
 {id:'region-missing-setting',where:'tissueAt, layoutAt',what:'A setting that is not given takes its default from evidence.js.',
  why:'A picture of the layers must work without a full list of settings.',effect:'checkSettings names every setting that was filled in. This file does not.',evidence:'assumption'},
 {id:'region-fat-share',where:'tissueAt',what:'When scalpThickness is not 1 the fat takes the difference, but only inside its published range. The rest is shared by all other soft layers in proportion.',
  why:'The measured spread sits under the skin, yet fat cannot shrink below nothing.',effect:'At 0.6 the crown keeps 0.7 mm of fat and its skin is 15 % thinner. At the temple and nape the muscle takes most of it.',evidence:'assumption'},
 {id:'region-skull-fixed',where:'tissueAt',what:'Skull thickness does not follow scalpThickness.',why:'No link was found in the notes.',effect:'Look of the cutaway only, the skull is rigid.',evidence:'assumption'},
 {id:'region-press-places',where:'pressSites',what:'The nape has no pressing site and uses the back of the head. The temple value was taken on skin without hair. The value between the brows is not used.',
  why:'Note 09 has eight sites.',effect:'Pressing stiffness of the nape is a guess.',evidence:'assumption'},
 {id:'region-glide',where:'slideTaper, fixedEdge',what:'The glide of the scalp grows from 0 at the fixed edge to its full size 30 mm above it, along a smooth curve. Neck, ear and brow set the height of the edge. In front the edge lies 14 mm under the middle of the brow, so that the brow glides half as far as the crown.',
  why:'A glide of 6 mm was measured about 3 cm above the edge at the back (01-L122). A brow that is lifted moves 5.8 mm, 60 % of it in the glide layer (02-G15, 02-G16), the crown 12 mm (02-G01). The way between was not measured.',effect:'Glide close to the nape, over the temples and behind the ears is a guess. The upper half of an ear goes along with the scalp.',evidence:'assumption'},
 {id:'region-tight-spots',where:'slideTaper',what:'Two places where the galea is tied down more firmly are left out: the upper line of the temple muscle and the rear end of the middle seam.',
  why:'They are described, never measured.',effect:'The model glides too easily there.',evidence:'assumption'},
 {id:'region-one-whorl',where:'whorl',what:'One whorl for every head: in the middle, 68 % of the way from nose bridge to back, turning clockwise. Hairs circle at its centre and point outwards from 40 mm on.',
  why:'Place and sense are the most common ones. The 40 mm are an assumption (04).',effect:'No heads with two whorls (about 2 %), with a counter-clockwise one (31 %) or with a diffuse crown.',evidence:'assumption'},
 {id:'region-whorl-centre',where:'layoutAt',what:'Within 1 mm of the whorl centre the direction has no meaning. It is still returned as a unit vector.',
  why:'Every whorl has such a point.',effect:'`agreement` is close to 0 there.',evidence:'derived'},
 {id:'region-hairline-lean',where:'layoutAt',what:'The front edge leans 11 degrees to the wearer\'s right.',why:'Half of the difference between the sides, measured on East Asian men (04-R10).',effect:'Other people may lean less or the other way.',evidence:'derived'},
 {id:'region-nape-streams',where:'layoutRegions',what:'The side streams of the nape turn outwards.',why:'49 % of people have this, 51 % the opposite (04-R03).',effect:'Half of all people look different there.',evidence:'assumption'},
 {id:'region-middle-line',where:'layoutAt',what:'The outward part of a direction fades to zero over about 10 mm at the middle line.',
  why:'Left and right point to different sides. Without this they would meet in a seam.',effect:'Hairs on the middle line point straight forward or down.',evidence:'assumption'},
 {id:'region-smooth-normal',where:'scalpNormal, layoutAt',what:'The direction of the skin is taken over 3.7 mm. For the direction in which hairs lean, 15 mm are used first.',why:'The head map has facets of 1.8 mm. They are not real.',effect:'Bumps smaller than 4 mm do not tilt a hair.',evidence:'derived'},
 {id:'region-nape-order',where:'layoutAt',what:'Hairs of the nape scatter 0.4 times as much in direction as elsewhere.',why:'10 against 25 degrees in note 04, both assumptions.',effect:'Neater nape.',evidence:'assumption'}
]

const columns=135,rows=167,perRadian=50,startU=-1.34,startV=-1.12,endU=1.34,endV=2.2

/** Point from which the head map measures its radii.
 * @returns {number[]} x, y, z in head axes [mm]
 * @equation none
 * @source `coord` in lab/groom.js
 * @limits none
 */
const middle=[0,8,53]
const usual=defaults(),radians=PI/180

/** Point of the scalp at a place, the same surface as `surface(u, v)` in lab/grid.js.
 * @param {number} u - place from side to side [rad]
 * @param {number} v - place from front to back [rad]
 * @param {number[]} out - receives x, y, z [mm]
 * @returns {number[]} x, y, z in head axes [mm]
 * @equation point = middle + r (sin u, sin v cos u, cos v cos u), r = straight mix of the four nearest radii
 * @source lab/data.js `shell`, radii of mint.glb every 0.02 rad
 * @limits see limits: region-map-edge
 */
export function scalpPoint(u,v,out=[0,0,0]){
 // The last cell ends a hair before the last column, so its neighbour exists.
 const x=min(max((u-startU)*perRadian,0),columns-1-1e-9),y=min(max((v-startV)*perRadian,0),rows-1-1e-9)
 const i=floor(x),j=floor(y),r=x-i,t=y-j,k=j*columns+i,d=shell
 const radius=(1-t)*((1-r)*d[k]+r*d[k+1])+t*((1-r)*d[k+columns]+r*d[k+columns+1])
 const side=min(max(u,startU),endU),back=min(max(v,startV),endV)
 out[0]=radius*sin(side)
 out[1]=middle[1]+radius*sin(back)*cos(side)
 out[2]=middle[2]+radius*cos(back)*cos(side)
 return out
}

/** Radii of the whole head in millimetres, unpacked when they are asked for the first time.
 * @returns {Float32Array} row by row: u from -90 to 90 degrees, v from -180 to 180 [mm]
 * @equation two bytes per place, low one first, divided by `unit`
 * @source head-radii.js
 * @limits see limits: region-beyond-map
 */
function outer(){
 if(!outer.radii){
  const bytes=atob(headRadii.text),all=outer.radii=new Float32Array(bytes.length/2)
  for(let n=0;n<all.length;n++)all[n]=(bytes.charCodeAt(2*n)+256*bytes.charCodeAt(2*n+1))/headRadii.unit
 }
 return outer.radii
}
/** Distance of the skin from the middle of the head, for the whole head.
 * @param {number} u - place from side to side, -PI/2 to PI/2 [rad]
 * @param {number} v - place from front to back, -PI to PI [rad]
 * @returns {number} distance [mm]
 * @equation straight mix of the four nearest radii
 * @source head-radii.js
 * @limits see limits: region-beyond-map
 */
function outerRadius(u,v){
 const {steps}=headRadii,all=outer(),x=(u/PI+.5)*steps,y=(v/PI+1)*steps,i=min(steps-1,max(0,floor(x))),j=min(2*steps-1,max(0,floor(y))),r=x-i,t=y-j,k=j*(steps+1)+i,q=k+steps+1 // not a limit: the last cell holds its own end
 return (1-t)*((1-r)*all[k]+r*all[k+1])+t*((1-r)*all[q]+r*all[q+1])
}
const atEdge=[0,0,0]
/** Point of the skin in any direction from the middle of the head: on the map of the scalp the same as `scalpPoint`, beyond it the forehead, the temples, the skin behind the ears, the face and the neck.
 * @param {number} u - place from side to side; past a quarter turn it goes on behind the side of the head [rad]
 * @param {number} v - place from front to back, any number of turns [rad]
 * @param {number[]} out - receives x, y, z [mm]
 * @returns {number[]} x, y, z in head axes [mm]
 * @equation point = middle + r (sin u, sin v cos u, cos v cos u); beyond the map r = outer radius + (map - outer radius at the nearest edge) (1 - t^2 (3 - 2t)), t = way past the edge / 0.1 rad
 * @source lab/data.js `shell` and head-radii.js, both measured on mint.glb
 * @limits see limits: region-beyond-map
 */
export function headPoint(u,v,out=[0,0,0]){
 if(abs(u)>PI/2){u=sign(u)*PI-u;v+=PI}
 if(abs(v)>PI)v-=2*PI*round(v/(2*PI))
 if(u>=startU&&u<=endU&&v>=startV&&v<=endV)return scalpPoint(u,v,out)
 const side=min(max(u,startU),endU),before=v<startV?startV-v:startV-v+2*PI,behind=v>endV?v-endV:v-endV+2*PI
 const inside=v>=startV&&v<=endV,back=inside?v:before<behind?startV:endV
 const past=min(1,hypot(u-side,inside?0:min(before,behind)*cos(u))/.1) // not a limit: further out the edge doesn't count
 let radius=outerRadius(u,v)
 if(past<1){
  scalpPoint(side,back,atEdge)
  radius+=(hypot(atEdge[0]-middle[0],atEdge[1]-middle[1],atEdge[2]-middle[2])-outerRadius(side,back))*(1-past*past*(3-2*past))
 }
 out[0]=radius*sin(u);out[1]=middle[1]+radius*sin(v)*cos(u);out[2]=middle[2]+radius*cos(v)*cos(u)
 return out
}

const near=[0,0,0],far=[0,0,0]
/** Outward direction of the skin at a place.
 * @param {number} u - place from side to side [rad]
 * @param {number} v - place from front to back [rad]
 * @param {number[]} out - receives the unit vector [none]
 * @param {number} reach - how far to either side the skin is looked at [rad]
 * @returns {number[]} unit vector pointing away from the head [none]
 * @equation normal = Pu x Pv from differences over 2 x reach
 * @source geometry of `scalpPoint`
 * @limits see limits: region-smooth-normal, region-map-edge
 */
export function scalpNormal(u,v,out=[0,0,0],reach=.02){
 // A place beyond the map is first moved to its edge. On the edge itself only the inner neighbour counts.
 const side=min(max(u,startU),endU),back=min(max(v,startV),endV)
 scalpPoint(side+reach,back,far);scalpPoint(side-reach,back,near)
 const ax=far[0]-near[0],ay=far[1]-near[1],az=far[2]-near[2]
 scalpPoint(side,back+reach,far);scalpPoint(side,back-reach,near)
 const bx=far[0]-near[0],by=far[1]-near[1],bz=far[2]-near[2]
 const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,size=sqrt(x*x+y*y+z*z)
 out[0]=x/size;out[1]=y/size;out[2]=z/size
 return out
}

/** Turns anchor lines into short straight pieces on the right-hand side of the head map.
 * @param {number[][][]} lines - lines as lists of (u, v) places [rad] or (x, y, z) points [mm]
 * @returns {Float64Array} six numbers per piece: start and end point [mm]
 * @equation none, cuts every line of (u, v) places into pieces of at most 0.13 rad
 * @source none, bookkeeping
 * @limits a piece leaves the skin by at most 0.2 mm
 */
function anchorLines(lines){
 const pieces=[]
 for(const line of lines)for(let k=0;k<line.length-1;k++){
  const a=line[k],b=line[k+1],steps=a.length===3?1:Math.ceil(hypot(a[0]-b[0],a[1]-b[1])/.13)||1 // not a limit: a point is one piece
  for(let i=0;i<steps;i++)for(const t of [i/steps,(i+1)/steps]){
   const place=a.map((x,axis)=>x+(b[axis]-x)*t)
   pieces.push(...(a.length===3?place:scalpPoint(place[0],place[1])))
  }
 }
 return Float64Array.from(pieces)
}

/** Shortest distance from a point to the pieces of an anchor, both sides of the head taken as one.
 * @param {number[]} point - x, y, z; the sign of x is ignored [mm]
 * @param {Float64Array} pieces - result of `anchorLines` [mm]
 * @returns {number} distance [mm]
 * @equation distance from a point to a straight piece
 * @source none, geometry
 * @limits see limits: region-straight-distance
 */
function lineDistance(point,pieces){
 const px=abs(point[0]),py=point[1],pz=point[2]
 let best=Infinity
 for(let k=0;k<pieces.length;k+=6){
  const ax=pieces[k],ay=pieces[k+1],az=pieces[k+2],bx=pieces[k+3]-ax,by=pieces[k+4]-ay,bz=pieces[k+5]-az
  const size=bx*bx+by*by+bz*bz,t=size?min(1,max(0,((px-ax)*bx+(py-ay)*by+(pz-az)*bz)/size)):0 // not a limit: stays on the piece
  const x=px-ax-t*bx,y=py-ay-t*by,z=pz-az-t*bz,d=x*x+y*y+z*z
  if(d<best)best=d
 }
 return sqrt(best)
}

/** Width of the change between two regions, and how far around its anchor a region is even.
 * @returns {object} {tissue, layout, core}: scale of the fading for thickness and pressing, for hairs, and rounding at the anchor line [mm]
 * @equation nine tenths of a change happen within 2.2 x scale to either side together: 22 mm for thickness, 15 mm for hairs
 * @source none, an assumption; hairs change faster because hairlines do
 * @limits see limits: region-blend
 */
export const softness={tissue:10,layout:7,core:6}

/** Shares of all regions at a point. They add up to 1.
 * @param {number[]} point - x, y, z in head axes [mm]
 * @param {Float64Array[]} anchors - pieces of every region [mm]
 * @param {Float64Array} out - receives one share per region [share]
 * @param {number} blend - scale of the fading [mm]
 * @returns {number} number of the region with the largest share [none]
 * @equation share = exp(-d/blend) / sum exp(-d/blend), d = sqrt(distance^2 + 6^2)
 * @source none, an assumption
 * @limits see limits: region-blend
 */
function shareOut(point,anchors,out,blend){
 let nearest=0
 for(let k=0;k<anchors.length;k++){
  const d=lineDistance(point,anchors[k])
  out[k]=sqrt(d*d+softness.core*softness.core)
  if(out[k]<out[nearest])nearest=k
 }
 const least=out[nearest]
 let sum=0
 for(let k=0;k<anchors.length;k++)sum+=out[k]=exp((least-out[k])/blend)
 for(let k=0;k<anchors.length;k++)out[k]/=sum
 return nearest
}

/** Anchor lines of the 7 thickness regions. Two numbers are a place (u, v), three are a point. Right-hand half, the left is its mirror image.
 * @returns {object} region of `layerTable`: list of lines [rad or mm]
 * @equation none, placed by landmarks of this head: hairline v = -1.04, middle seam u = 0, widest point z = 85, ear canal z = 14, bony point at the back z = 12
 * @source places of 01-layers, table of regions; landmarks measured on mint.glb
 * @limits see limits: region-anchors
 */
export const tissueRegions={
 frontalHairline:[[[0,-1.05],[.7,-1.05]]],
 midFrontal:[[[0,-.6],[.45,-.6]]],
 vertex:[[[0,.15],[0,.82]]],
 parietal:[[[.77,0],[.77,.9]]],
 temporal:[[[75,-12,57],[75,22,57]]],
 occipital:[[[0,1.5],[.5,1.5]],[[0,1.85],[.5,1.85]]],
 nape:[[[0,86,-12],[35,79,-12],[50,66,-12]]]
}

/** Anchor lines of the pressing sites. The nape copies the back of the head.
 * @returns {object} site of `pressTable`: list of lines [rad or mm]
 * @equation none, placed by the words of the study: top, hairline, halfway between them, widest point of the side, halfway up from there
 * @source 09-contact, sites of 09-D05 to D12
 * @limits see limits: region-anchors, region-press-places
 */
export const pressSites={
 vertex:[[[0,0],[0,.6]]],
 frontScalp:[[[0,-.45],[.35,-.45]]],
 hairline:[[[0,-1.05],[.6,-1.05]]],
 upperSide:[[[.65,-.1],[.65,.6]]],
 aboveEar:[[[1.15,.1],[1.15,.8]]],
 back:[[[0,1.45],[.5,1.45]],[[0,86,-12],[50,66,-12]]],
 temple:[[[1.1,-.9],[1.1,-.8]]]
}

/** Anchor lines of the 11 layout regions. The crown is a point, the centre of the whorl.
 * @returns {object} region of `layoutTable`: list of lines [rad or mm]
 * @equation none, placed at the stated shares of the way from nose bridge to the bony point at the back (358 mm on this head): 34 % is v = -0.457, 50 % 0.147, 68 % 0.82, 85 % 1.447
 * @source 04-layout, table a; 354 mm between the same landmarks in 04-T06
 * @limits see limits: region-anchors, region-nape-streams
 */
export const layoutRegions={
 frontEdge:[[[0,-1.06],[.5,-1.06]]],
 frontCorner:[[[.66,-1.05],[.78,-1.05]]],
 frontal:[[[0,-.8],[.45,-.8]],[[0,-.457],[.5,-.457]]],
 midScalp:[[[0,.147],[.55,.147]]],
 crown:[[[0,.82],[0,.82]]],
 side:[[[1.15,-.35],[1.15,1.2]]],
 templePoint:[[[1.08,-1.03],[1.12,-1.03]]],
 sideburn:[[[73,-9,56],[72,-8,40]]],
 back:[[[0,1.447],[.8,1.447]],[[0,1.75],[.8,1.75]]],
 nape:[[[0,88,-10],[40,76,-8]]],
 behindEar:[[[72,34,35],[70,34,20]]]
}

const tissueKeys=Object.keys(tissueRegions),tissueAnchors=tissueKeys.map(key=>anchorLines(tissueRegions[key]))
const pressKeys=Object.keys(pressSites),pressAnchors=pressKeys.map(key=>anchorLines(pressSites[key]))
const layoutKeys=Object.keys(layoutRegions),layoutAnchors=layoutKeys.map(key=>anchorLines(layoutRegions[key]))
const softLayers=['horn','epidermis','dermis','fat','galea','loose','lining','muscle']
const tissueShare=new Float64Array(tissueKeys.length),pressShare=new Float64Array(pressKeys.length),layoutShare=new Float64Array(layoutKeys.length)
const here=[0,0,0],up=[0,0,0]

/** Mixes one column of a table by the shares of its regions.
 * @param {string[]} keys - regions in the order of the shares [none]
 * @param {Float64Array} share - share of each region [share]
 * @param {Function} value - reads the number of a region [unit of the table]
 * @returns {number} the mix [unit of the table]
 * @equation sum of share x value
 * @source none, bookkeeping
 * @limits none
 */
function mix(keys,share,value){
 let sum=0
 for(let k=0;k<keys.length;k++)sum+=share[k]*value(keys[k])
 return sum
}

/** Thickness of every layer at a place, and how hard the place is to press in.
 * @param {number} u - place from side to side [rad]
 * @param {number} v - place from front to back [rad]
 * @param {object} settings - `scalpThickness` is used [factor]
 * @returns {object} {whole, horn, epidermis, dermis, fat, galea, loose, lining, muscle, skull, slide [mm], press [N], neck [ratio], region}; `whole` is the sum of the eight soft layers; `slide` is the published glide at the region, for information; `press` is K without the setting `pressStiffness`; `neck` is the part of the muscle that belongs to the neck, the rest is the one of the temple, 0 where there is none
 * @equation layer = sum over regions of share x table; fat + (factor - 1) x whole, the rest shared in proportion
 * @source 01-layers (table by region), 09-contact (K by site)
 * @limits see limits: region-tables, region-fat-share, region-missing-setting, region-press-places, region-map-edge
 */
export function tissueAt(u,v,settings=usual){
 const factor=settings.scalpThickness??usual.scalpThickness,out={whole:0}
 headPoint(u,v,here)
 const nearest=shareOut(here,tissueAnchors,tissueShare,softness.tissue)
 let whole=0
 for(const layer of softLayers)whole+=out[layer]=mix(tissueKeys,tissueShare,key=>layerTable[key][layer].mm)
 out.neck=out.muscle&&tissueShare[tissueKeys.indexOf('nape')]*layerTable.nape.muscle.mm/out.muscle
 if(factor!==1){
  const wanted=whole*factor,rest=whole-out.fat
  const least=min(out.fat,mix(tissueKeys,tissueShare,key=>layerTable[key].fat.low)),most=max(out.fat,mix(tissueKeys,tissueShare,key=>layerTable[key].fat.high))
  const fat=min(most,max(least,wanted-rest)),scale=(wanted-fat)/rest
  for(const layer of softLayers)out[layer]*=scale
  out.fat=fat
  whole=wanted
 }
 out.whole=whole
 out.skull=mix(tissueKeys,tissueShare,key=>layerTable[key].skull.mm)
 out.slide=mix(tissueKeys,tissueShare,key=>layerTable[key].slide.mm)
 shareOut(here,pressAnchors,pressShare,softness.tissue)
 out.press=mix(pressKeys,pressShare,key=>pressTable[key].K)
 out.region=tissueKeys[nearest]
 return out
}

/** Depths at which a block of scalp changes, where its layers have a given thickness.
 * @param {object} at - result of `tissueAt` [mm]
 * @returns {object} {thick: from the skin down through the bone, galea: lower face of the galea, loose: lower face of the loose layer} [mm]
 * @equation sums of the layers from the skin down
 * @source `tissueAt`; what is bound to the skin and what stays with the bone: see limit tissue-moves in skin-material.js
 * @limits none
 */
function blockOf(at){
 const sheet=at.horn+at.epidermis+at.dermis+at.fat+at.galea
 return {thick:at.whole+at.skull,galea:sheet,loose:sheet+at.loose}
}
/** The blocks of scalp under the locs of a crop, as thick as they are drawn.
 * @param {object[]} strands - locs on show: patch, patchBoxes [none, rad]
 * @param {object} settings - scalp settings, see `tissueAt` [none]
 * @returns {(object[]|null)} one per piece, see `blockOf`; null for the whole head [mm]
 * @equation the layers in the middle of the piece
 * @source `tissueAt`
 * @limits none
 */
export function blocksOf(strands,settings){
 const boxes=strands[0]?.patch?strands[0].patchBoxes:null
 return boxes?boxes.map(([u,v])=>blockOf(tissueAt(u,v,settings))):null
}

/** The whorl at the crown.
 * @returns {object} {place [u, v] rad, point [x, y, z] mm, reach mm, sense}: sense 1 is clockwise for someone who looks at the head from outside [rad, mm, none]
 * @equation place = 68 % of the way from nose bridge to the bony point at the back
 * @source 04-W01 clockwise in 69 %; 04-W09 62.5 mm behind the ear canal, which is v = 0.79 here and 3 mm away; reach: assumption of 04
 * @limits see limits: region-one-whorl
 */
export const whorl={place:[0,.82],point:scalpPoint(0,.82),reach:evidence.whorlRadius.value,sense:1}

/** Front edge of the hair sections, where single hairs stand.
 * @param {number} u - place from side to side [rad]
 * @returns {number} v of the edge [rad]
 * @equation v = -1.032 - 0.017 |u|
 * @source `partition` in lab/grid.js; the 134 drawn sections lie within 0.03 rad of it
 * @limits the drawn sections step by up to 2.7 mm around this line
 */
export const frontEdgeAt=u=>-1.032-.017*abs(u)

/** The front edge as straight pieces, both sides of the head.
 * @returns {Float64Array} six numbers per piece, as `lineDistance` reads them [mm]
 * @equation straight pieces between two points of `frontEdgeAt`
 * @source `frontEdgeAt`
 * @limits see limits: region-tables
 */
const edgePieces=anchorLines([[[0,frontEdgeAt(0)],[1.32,frontEdgeAt(1.32)]]])

/** Everything about how hairs stand at a place: how many, how steep, which way.
 * @param {number} u - place from side to side [rad]
 * @param {number} v - place from front to back [rad]
 * @param {object} settings - unitDensity, exitBlend, exitScatter, directionScatter are used [per cm2, share, deg, deg]
 * @returns {object} {region, factor, units, straight, exit, exitScatter, directionScatter, flow, agreement, edge, point, normal}: hairs relative to the back of the head [ratio], hair groups [per cm2], exit angle of straighter hair and of this hair above the skin [deg], SDs [deg], unit vector along the skin in which the free hairs lean, how well the regions agree on it (0 to 1), distance behind the front edge [mm], the point [mm] and its outward direction [none]
 * @equation exit = e + L (90 - e); flow = normalised sum of share x direction, each direction first laid on the skin; at the front edge turned by 11 deg; whorl: cos b x outwards + sin b x clockwise, b from 90 deg at the centre to 0 at 40 mm
 * @source 04-layout, table a and rules below it
 * @limits see limits: region-tables, region-blend, region-one-whorl, region-whorl-centre, region-hairline-lean, region-middle-line, region-nape-order, region-missing-setting
 */
export function layoutAt(u,v,settings=usual){
 const share=layoutShare,point=scalpPoint(u,v),normal=scalpNormal(u,v),broad=scalpNormal(u,v,up,.08),nearest=shareOut(point,layoutAnchors,share,softness.layout)
 const blend=settings.exitBlend??usual.exitBlend,groups=settings.unitDensity??usual.unitDensity
 const straight=mix(layoutKeys,share,key=>layoutTable[key].angle)
 // Direction of every region, laid on the skin. "Out" is away from the middle line.
 // The broad direction of the skin is used first: at the forehead "forward" points almost
 // straight out of the skin, so the smallest bump would turn the hairs.
 const outward=point[0]/sqrt(point[0]*point[0]+100)
 let x=0,y=0,z=0,nape=0,edgeShare=0
 for(let k=0;k<layoutKeys.length;k++){
  const key=layoutKeys[k],w=share[k],[out,front,above]=layoutTable[key].direction
  if(key==='nape')nape=w
  if(key==='frontEdge')edgeShare=w
  const [a,b,c]=key==='crown'?whorlDirection(point,broad):layOn([outward*out,-front,above],broad)
  x+=w*a;y+=w*b;z+=w*c
 }
 const agreement=sqrt(x*x+y*y+z*z)
 let flow=layOn(agreement>1e-9?[x,y,z]:layOn([0,-1,0],broad),normal)
 // The front edge turns towards the wearer's right. Seen from outside with the
 // forehead down, that is a turn from forward to -x.
 if(edgeShare>1e-3)flow=turnAbout(flow,normal,-evidence.hairlineLean.value*radians*edgeShare)
 return {region:layoutKeys[nearest],
  factor:mix(layoutKeys,share,key=>layoutTable[key].factor),
  units:mix(layoutKeys,share,key=>layoutTable[key].units)*groups/evidence.unitDensity.value,
  straight,exit:straight+blend*(90-straight),
  exitScatter:settings.exitScatter??usual.exitScatter,
  directionScatter:(settings.directionScatter??usual.directionScatter)*(1-.6*nape),
  flow,agreement,edge:v<frontEdgeAt(u)?0:lineDistance(point,edgePieces),point,normal}
}

/** Direction of the hairs around the whorl.
 * @param {number[]} point - x, y, z on the scalp [mm]
 * @param {number[]} normal - outward unit vector there [none]
 * @returns {number[]} vector along the skin, length 1 except within a few mm of the centre [none]
 * @equation cos b x r + sin b x (r x n); r points away from the centre, b = 90 deg x (1 - distance/40 mm), 0 beyond
 * @source 04-layout: turn from circling to outward at 4 cm (assumption), clockwise [04-W01]
 * @limits see limits: region-one-whorl, region-whorl-centre
 */
function whorlDirection(point,normal){
 let x=point[0]-whorl.point[0],y=point[1]-whorl.point[1],z=point[2]-whorl.point[2]
 const reach=sqrt(x*x+y*y+z*z),depth=x*normal[0]+y*normal[1]+z*normal[2]
 x-=depth*normal[0];y-=depth*normal[1];z-=depth*normal[2]
 const size=sqrt(x*x+y*y+z*z+1),turn=PI/2*max(0,1-reach/whorl.reach),along=cos(turn)/size,round=whorl.sense*sin(turn)/size
 return [along*x+round*(y*normal[2]-z*normal[1]),along*y+round*(z*normal[0]-x*normal[2]),along*z+round*(x*normal[1]-y*normal[0])]
}

/** Turns a direction along the skin around the outward direction.
 * @param {number[]} direction - unit vector along the skin [none]
 * @param {number[]} normal - outward unit vector [none]
 * @param {number} angle - turn, counter-clockwise for someone who looks at the skin from outside [rad]
 * @returns {number[]} turned unit vector [none]
 * @equation t cos a + (n x t) sin a
 * @source none, geometry
 * @limits the direction must lie in the skin
 */
export function turnAbout(direction,normal,angle){
 const [x,y,z]=direction,[p,q,r]=normal,c=cos(angle),s=sin(angle)
 return [c*x+s*(q*z-r*y),c*y+s*(r*x-p*z),c*z+s*(p*y-q*x)]
}

/** Lays a direction on the skin: takes away the part that points in or out and gives the rest length 1.
 * @param {number[]} direction - any vector [none]
 * @param {number[]} normal - outward unit vector [none]
 * @returns {number[]} unit vector along the skin [none]
 * @equation t = (d - (d . n) n) / |d - (d . n) n|
 * @source 04-layout, "hair vector": the direction projected on the skin and normalised
 * @limits none on this head: no region's direction is exactly at a right angle to the skin inside the map
 */
export function layOn(direction,normal){
 const inward=direction[0]*normal[0]+direction[1]*normal[1]+direction[2]*normal[2]
 const x=direction[0]-inward*normal[0],y=direction[1]-inward*normal[1],z=direction[2]-inward*normal[2],size=sqrt(x*x+y*y+z*z)
 return [x/size,y/size,z/size]
}

/** Height of the line where the scalp is tied to the skull, around the head.
 * @returns {number[][]} pairs of the turn from the back (0) over the ear (90) to the face (180) and the height z [deg, mm]
 * @equation none, landmarks of this head
 * @source which edges are fixed: 01-L111 (nuchal line, over the mastoid, above the ear canal, top of the cheek arch, outer rim of the eye socket); in front no bone holds the scalp (01-L110), and the brow glides 0.47 times as far as the crown: 60 % of 5.8 mm (02-G15, 02-G16) against 62 % of 12 mm (02-G01, 01-L118, 01-L122). Heights measured on mint.glb: bony point at the back 12, bone behind the ear 4, ear canal and cheek arch 18 to 20, upper lid 35, middle of the brow 50
 * @limits see limits: region-glide
 */
export const fixedEdge=[[0,12],[34,8],[67,4],[85,18],[105,20],[141,32],[180,36]]

/** Share of the whole glide that a place of the scalp makes when the scalp slides over the skull.
 * @param {number} u - place from side to side [rad]
 * @param {number} v - place from front to back [rad]
 * @returns {number} 0 where the scalp is tied down, 1 where it glides freely [share]
 * @equation t^2 (3 - 2t), t = height above `fixedEdge` / 30 mm, kept between 0 and 1
 * @source 01-L122: 6 mm glide in the donor area, about 3 cm above the line at the back
 * @limits see limits: region-glide, region-tight-spots
 */
export function slideTaper(u,v){
 headPoint(u,v,here)
 const turn=atan2(abs(here[0]),here[1]-middle[1])/radians
 let k=0
 while(k<fixedEdge.length-2&&turn>fixedEdge[k+1][0])k++
 const [from,low]=fixedEdge[k],[to,high]=fixedEdge[k+1],part=(turn-from)/(to-from),edge=low+(high-low)*part*part*(3-2*part)
 const t=min(1,max(0,(here[2]-edge)/30))
 return t*t*(3-2*t)
}

/** Name of a place in plain words, with the side as the wearer feels it.
 * @param {number} u - place from side to side [rad]
 * @param {number} v - place from front to back [rad]
 * @returns {string} for example "Side above the ear, wearer's left" [none]
 * @equation none, the layout region with the largest share; no side within 8 mm of the middle line
 * @source titles of `layoutTable`
 * @limits a name has a sharp border, the values do not
 */
export function regionName(u,v){
 scalpPoint(u,v,here)
 const title=layoutTable[layoutKeys[shareOut(here,layoutAnchors,layoutShare,softness.layout)]].title
 return abs(here[0])<8?title:title+(here[0]>0?', wearer\'s left':', wearer\'s right')
}
