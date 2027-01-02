// Shapes and patterns of the scalp as plain arrays: the skin over a section,
// the layered block or window of the cutaway, the roots standing in it, the
// map of hair openings, and two repeating skin patterns. No THREE, no DOM.
// All lengths are millimetres in the head's own axes (x side, y back, z up).
import {uniform} from '../cycles.js'
const {PI,sin,cos,min,max,abs,floor,ceil,round,sqrt,hypot,exp}=Math

/** Every cap, made-up number and simplification in this file.
 * @returns {object[]} one entry per simplification [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'thin-label',where:'labelsAt, cutLabels, cutaway',what:'A layer thinner than 0.01 mm gets no label, a muscle thinner than 0.5 mm gets none either.',
  why:'The muscles of temple and neck end at a border. Thickness is mixed over some cm between two head areas, so there they fade out to nothing.',effect:'It is still drawn, but too thin to see.',evidence:'derived'},
 {id:'two-muscles',where:'labelsAt, layerLook, neckMuscle',what:'The muscle layer stands for two: the temple muscle at the side, and the muscles of the neck (trapezius and the ones under it) at the nape. Between them the larger part gives the name. The thin flat muscles of forehead and back of the head, which belong to the galea, have no layer.',
  why:'One layer is enough for the pull of a hair, which ends above it. The thickness of the flat muscles on the head itself was found for the forehead only.',effect:'Both have the same colour and grain. In truth the neck has several muscles in different directions, with sheets between them.',evidence:'assumption'},
 {id:'colour-range',where:'skinColour',what:'Lightness outside 15 to 60 is moved to the nearest end. Above 50 the hue of 50 is kept.',
  why:'The published palette stops at 50.',effect:'Very dark or very light settings keep the nearest known hue.',evidence:'assumption'},
 {id:'lip-colour',where:'lipColours',what:'Lips have the chroma of the skin and a hue angle 15 degrees redder. The upper lip is 3 L* darker than the skin, the lower one 4 L* lighter.',
  why:'For Black women the source says: redder, same chroma, same lightness on average. It gives no numbers. 15 degrees lead from the skin to the hue angle of 43 degrees measured on 1,000 Korean women. The split into a darker upper and a lighter lower lip is a habit of photos, set by eye.',
  effect:'One usual colour. Real lips differ much from person to person, also with patches.',evidence:'assumption'},
 {id:'colour-cut',where:'labToRGB',what:'Colours that a screen cannot show are cut to 0 or 1 per channel.',
  why:'sRGB is smaller than CIELAB.',effect:'None for skin between L* 15 and 60.',evidence:'derived'},
 {id:'default-tone',where:'skinPatch, ruledSkin, layerColours',what:'Without a skinTone setting L* 30 is used.',
  why:'It is the default of the settings table.',effect:'None when the settings are passed on.',evidence:'derived'},
 {id:'smallest-grid',where:'skinPatch, ruledSkin, cutaway, poreMap',what:'Every grid has at least 2 points per side.',
  why:'A triangle needs three points.',effect:'Only patches smaller than one step are affected.',evidence:'derived'},
 {id:'tile-tones',where:'pigmentTile, smooth',what:'Tone, dot and patch values are cut to 0 to 1 before they are stored as bytes.',
  why:'A byte has 256 steps.',effect:'None with the numbers used now: tones run from 0.18 to 0.98.',evidence:'derived'},
 {id:'layer-colours',where:'layerLook, follicleTubes',what:'All layer colours and all wetness values (`rough`) are chosen by eye. Dermis and bone started from measured colours, then the dermis was made warmer and lighter (#C4B1B4 to #CDAB9E) and the bone lighter and pinker (#C0B094 to #E0C9B2). Horn, fat, galea, loose layer, lining, muscle, marrow, root and gland never had a measured start.',
  why:'No colour values exist for fresh scalp fat, galea or loose layer (08, Not found). The measured graft and dry bone looked grey next to photos of fresh tissue.',effect:'The cutaway is a teaching picture, not a colour reference.',evidence:'assumption'},
 {id:'skull-parts',where:'layerLook, marrowAt in skin-material.js',what:'The share of marrow in the bone follows one measured curve for the whole head: 80 % in the middle, at 49 % of the depth, and 10 % at both faces. Places with less than 10 to 30 % are drawn as solid plates, which makes the outer plate about 15 % and the inner one about 17 % of the thickness (the same study counted 19 and 15 %).',
  why:'The curve was measured in the parietal bone, the bone under the crown, of four men of 76 to 86 years (Alexander et al. 2017, ARL-TR-7962). The pores of the plates are 0.09 mm wide, too fine for this picture.',effect:'The bone of the forehead has less marrow (72 %), deeper down, and a thicker inner plate (34 %). Younger people may have less marrow. Look of the bone only, no force uses it.',evidence:'measured'},
 {id:'cut-floor',where:'cutaway, floorDepth, top, floorOf',what:'In the head the window ends on the bone surface. The steps of the floor take 38, 10, 14, 20 and 18 % of its length. Each step lies at most 0.06 mm (or a quarter of the layer) under the top of its layer, the wall between two steps takes 3.5 % of the length, the last one 1.2 %.',
  why:'Each step shows one layer from above.',effect:'The steps are a display choice, no surgeon cuts like this.',evidence:'assumption'},
 {id:'cut-skirt',where:'cutaway, addRim',what:'In the head the walls go on 0.3 mm under the floor. Round the opening a brown strip runs under the skin, 0.015 mm deep at the rim and 0.2 mm deep 1 mm outside, and a second hidden wall stands there.',
  why:'The drawn head has flat facets that lie up to 0.15 mm above and 0.07 mm below the exact surface the cut is made on. Background showed through the hairline gaps, and lamp light leaked in where the wall meets the floor.',effect:'Hidden, except for a brown hairline at the rim where the drawn head lies low.',evidence:'measured'},
 {id:'cut-flat-map',where:'cutaway',what:'Millimetres along the cut are turned into scalp angles with one fixed factor for the whole window.',
  why:'It keeps the opening in the skin and the cut faces on exactly the same line.',effect:'At 20 mm from the middle the true length differs by up to about 3 % at the crown and more near the ears.',evidence:'derived'},
 {id:'root-count',where:'follicleTubes, standingRoots',what:'At most `maximum` roots are built (default 80), nearest to the cut first, counted over all sections together. The rest are counted in `skipped`.',
  why:'Each root has about 1,000 points.',effect:'A long cut shows fewer roots than exist. The number is returned, never hidden.',evidence:'assumption'},
 {id:'root-band',where:'cutaway, rootsNear, removes',what:'Roots are drawn when their opening lies between 0.9 mm in front of the cut and 0.1 mm behind it (block: 0.9 mm behind, 0.05 mm in front) and at least 0.3 mm from both ends of the cut.',
  why:'They stand in front of the cut face like roots freed by a dissection.',effect:'Roots further away are left out.',evidence:'assumption'},
 {id:'block-roots',where:'block',what:'Roots that open within 0.45 mm of a cut face are moved onto it, and what sticks out of or behind the face is pressed to a quarter. Glands and muscles are turned until they lie along the face. Near a corner of the block they end at the other cut face, as if the knife had gone through them. At most `maximum` roots (default 160) are drawn, nearest first, the rest are counted in `skipped`.',
  why:'A cut lays open the roots it passes. Deeper ones would be hidden in the block.',effect:'The hair above the skin and its root in the face are up to 0.45 mm apart. A strongly bent root looks flatter than it is.',evidence:'assumption'},
 {id:'block-floor',where:'block',what:'The block ends at the inner face of the skull.',
  why:'The research covers the scalp and the skull.',effect:'Nothing under the bone is shown.',evidence:'derived'},
 {id:'root-profile',where:'follicleRadius, ease',what:'Widths come from separate studies: opening 0.214, root 0.28, bulb 0.31, hair from the record. The smooth shape between them is drawn by hand: collar 0.065 mm wider on each side than the opening, narrowest 0.34 mm above the lower end, the club of a resting root 1.55 times the hair.',
  why:'No complete width profile of a coiled root was found.',effect:'Shape of the outline only.',evidence:'assumption'},
 {id:'gland-shape',where:'glandLobes',what:'The oil gland is 6 balls of 0.17 to 0.39 mm, 12 % taller than wide, spread by chance over about 120 degrees at a third of the root. One gland per root.',
  why:'Lobe size and depth were measured (0.13 to 0.39 mm), the arrangement was not.',effect:'Look only. In the pictures they still read as small balls.',evidence:'assumption'},
 {id:'muscle-shape',where:'muscleBand',what:'One muscle per hair group, 0.25 mm wide, 0.12 mm thick, 30 degrees to the skin, fixed to the first hair of the group, straight with a sag of 0.10 mm, at least 0.3 mm long. It ends 0.13 mm under the skin and does not avoid other roots.',
  why:'Width, angle and place come from one face and one drawing (03 G08, G12, P06, P32). The thickness is made up.',effect:'Look only, it does not pull. Long bands can cross a neighbouring root.',evidence:'assumption'},
 {id:'hair-width-default',where:'poreMap, follicleTubes',what:'A record without hair widths gets 98 by 58 um, a round hair of the mean of both.',
  why:'Older records and test shapes have no widths.',effect:'None with the records of follicle.js, which carry both widths.',evidence:'assumption'},
 {id:'pore-reach',where:'poreMap',what:'A place on the skin knows only the nearest hair group, and only within 1.1 mm.',
  why:'One lookup per pixel keeps a whole head fast.',effect:'Halos of close neighbours stop halfway between them instead of overlapping.',evidence:'derived'},
 {id:'pore-grid',where:'poreMap',what:'Which group is nearest is stored on a 0.25 mm grid. The grid is made of angles and counts with a head radius of 92 mm. It covers u -1.34 to 1.34 and v -1.12 to 2.2 rad unless other bounds are given.',
  why:'Memory: 4.8 MB for a whole head.',effect:'The border between two halos can be off by half a cell. Openings outside the bounds are not drawn. Pore centres are exact.',evidence:'derived'},
 {id:'pore-count',where:'poreMap',what:'A hair group shows at most 8 hairs in the skin. More are counted in `crowded`.',
  why:'The shader looks at each hair of a group.',effect:'None with groups of 1 to 5 hairs.',evidence:'assumption'},
 {id:'cells-near',where:'cells',what:'The second nearest point is searched in the 3 by 3 cells around.',
  why:'Speed.',effect:'A line can be missing in about one corner in a thousand.',evidence:'derived'},
 {id:'relief-from-cheek',where:'reliefTile',what:'Drawn by eye after close photos of shaved scalp: low domes 1.05 mm apart and up to 45 um high, lines 0.60 mm apart and up to 13 um deep, lines 0.24 mm apart and up to 9 um deep, bumps of 5 um on 42 um and 7 um on 95 um. Each field varies from half to one and a half times these heights.',
  why:'No scalp value was found. Measured are only cheeks: lines 0.26 mm apart and 25 um high, bumps 2.2 um high and 42 um wide (08 R01 to R05). With those numbers alone the scalp looked like polished clay.',effect:'Only the spacing of the finest lines and bumps is close to a measurement. Heights are a look.',evidence:'assumption'},
 {id:'relief-stored',where:'reliefTile',what:'Slopes are stored as bytes from -0.8 to 0.8. Steeper ones are cut to 0.8.',
  why:'A byte has 256 steps.',effect:'0.5 % of the pattern is cut, all in furrow walls. One step is 0.006.',evidence:'derived'},
 {id:'relief-walls',where:'reliefTile',what:'Steep furrow walls (slope above 0.4) count as 0.4 when the pattern is too small to see and turns into roughness.',
  why:'Measured highlights follow the fine bumps, not the furrows (08 R05). Light from steep walls leaves the highlight.',effect:'Applies to 6.7 % of the pattern. Keeps the measured highlight width at a distance.',evidence:'derived'},
 {id:'relief-repeat',where:'reliefTile',what:'The skin lines repeat every 12 mm, the pigment net every 9 mm.',
  why:'Memory.',effect:'The shader hides the repeat by shifting between two copies.',evidence:'assumption'},
 {id:'net-shape',where:'pigmentTile',what:'The net is made of random round cells of 0.42 to 0.58 of the spacing. Only spacing, ring width and brightness steps are read from pictures. White dots have a radius of 0.105 to 0.14 mm with three soft rings, each placed in the most open of 14 random places.',
  why:'Nobody published a map of the net.',effect:'Look only, seen only under a magnifier.',evidence:'assumption'}
]

/** Layers from the skin surface to the bone, in this order.
 * @returns {string[]} layer keys as in evidence.js [none]
 * @equation none, bookkeeping
 * @source 01-layers, table of layers
 * @limits the muscle exists at the temple and nape only
 */
export const layerOrder=['horn','epidermis','dermis','fat','galea','loose','muscle','lining','skull']

/** Name, plain words and colour of each layer in the cutaway. Colours are sRGB without shine.
 * @returns {object} layer: {title, words, colour, second, rough, source, kind} [none]
 * @equation none, chosen or converted values
 * @source 08-look: X01 bone, X12 dermis graft, X13 fat and galea order, X14 muscle, K10 computed tissue, C25 pigment
 * @limits see limits: layer-colours, skull-parts
 */
export const layerLook={
 horn:{title:'Horn layer',words:'dead, clear outer cells',colour:'#CDB7A2',second:'#E0D2C2',rough:.45,source:'08-X15, clear horn; shade chosen',kind:'assumption'},
 epidermis:{title:'Outer skin (epidermis)',words:'holds the pigment, darkest along its lower edge',colour:'#4A2E20',second:'#24140D',rough:.5,source:'08-C25, X15; shade follows the skin tone',kind:'derived'},
 dermis:{title:'Dermis',words:'tough collagen, holds the upper part of the roots',colour:'#CDAB9E',second:'#AF8172',rough:.42,source:'08-X12 graft #C4B1B4 to #988178, made warmer and lighter by eye',kind:'assumption'},
 fat:{title:'Fat with fibre walls',words:'soft lobes; growing bulbs sit here',colour:'#EBC98C',second:'#DBA866',rough:.27,source:'08-X13 order only, yellower than K10 #A18772',kind:'assumption'},
 galea:{title:'Galea',words:'tough sheet that carries the pull',colour:'#DCC4BA',second:'#C09A8E',rough:.33,source:'08-X13 wet pink-white sheet',kind:'assumption'},
 loose:{title:'Loose layer',words:'thin wet sheets; the scalp slides here',colour:'#B98F86',second:'#6E4A45',rough:.26,source:'08-X13, X14; no colour value found',kind:'assumption'},
 muscle:{title:'Temple muscle',words:'closes the jaw; only at the sides of the head',colour:'#8E4A3C',second:'#6B3028',rough:.36,source:'08-X14 cadaver #8B4939, K10 #776260',kind:'assumption'},
 lining:{title:'Bone lining (pericranium)',words:'thin skin of the bone',colour:'#C9A28F',second:'#AE7F6D',rough:.34,source:'08-X14 order only',kind:'assumption'},
 skull:{title:'Skull',words:'bone',colour:'#E0C9B2',second:'#8A4A3A',rough:.55,source:'08-X01 #C0B094, made lighter and pinker by eye; marrow chosen',kind:'assumption'}
}

/** Name and plain words of the muscle layer where it belongs to the neck.
 * @type {object} {title, words} [none]
 * @equation none, names
 * @source anatomy: trapezius, splenius and semispinalis capitis end at the back of the skull
 * @limits see limits: two-muscles
 */
const neckMuscle={title:'Neck muscles',words:'hold the head up; they end at the back of the skull'}

/** Measured skin colours, darkest first: L*, a*, b*.
 * @type {number[][]} rows of L*, a*, b* [CIELAB, none]
 * @equation none, table
 * @source 08-look K02 and K12; first and last row are extended by hand
 * @limits see limits: colour-range
 */
const palette=[[15,8.3,10],[19.3,10.4,12.9],[26.7,12.4,17.4],[30,13,19.1],[37.2,13.6,22],[40,13.6,22.9],[45,13.4,23.9],[50,12.5,24.9]]

/** Colour of dark skin without shine for a given lightness.
 * @param {number} lightness - L* of the skin [L*]
 * @returns {object} {lab, linear, hex}: L*a*b* [CIELAB], linear RGB [0-1] and an sRGB text [none]
 * @equation Lab to XYZ (D65), then the standard sRGB matrix and curve; a*, b* interpolated
 * @source 08-K02 and K12: L* 30, a* 13.0, b* 19.1 gives #623E2A
 * @limits hue comes from faces, necks and arms; see limits: colour-range
 */
export function skinColour(lightness){
 const light=min(60,max(15,lightness))
 let k=0
 while(k<palette.length-2&&palette[k+1][0]<light)k++
 const low=palette[k],high=palette[k+1],t=min(1,max(0,(light-low[0])/(high[0]-low[0])))
 const a=low[1]+(high[1]-low[1])*t,b=low[2]+(high[2]-low[2])*t
 return {lab:[light,a,b],...labToRGB(light,a,b)}
}

/** Colours of the lips that go with a skin.
 * @param {number} lightness - L* of the skin [L*]
 * @returns {object} {upper, lower}: each with lab [CIELAB], linear RGB [0-1] and an sRGB text [none]
 * @equation chroma of the skin; hue angle 15 degrees redder; L* 3 darker for the upper lip, 4 lighter for the lower one
 * @source Baras et al., 914 women, 238 of them American Black (report in Dermatology News, mdedge.com/content/lips-color-characteristics-appear-vary-ethnicity-age): lips redder than the skin round them, no difference in chroma, and only in American Black women none in lightness. Hue angle 43 degrees of 1,000 lips (PMC10776892)
 * @limits see limits: lip-colour
 */
export function lipColours(lightness){
 const {lab:[light,a,b]}=skinColour(lightness),chroma=Math.hypot(a,b),hue=Math.atan2(b,a)-15*Math.PI/180
 const [upper,lower]=[light-3,light+4].map(l=>({lab:[l,chroma*Math.cos(hue),chroma*Math.sin(hue)],...labToRGB(l,chroma*Math.cos(hue),chroma*Math.sin(hue))}))
 return {upper,lower}
}

/** Convert a CIELAB colour to linear RGB and to sRGB text.
 * @param {number} light - lightness [L*]
 * @param {number} a - green to red, a* [none]
 * @param {number} b - blue to yellow, b* [none]
 * @returns {object} {linear, hex}: linear RGB [0-1], sRGB text [none]
 * @equation fy = (L+16)/116, fx = fy + a/500, fz = fy - b/200, cubed times the white point
 * @source CIE 1976, D65 white, 2 degree observer; 08 Colour conversion
 * @limits colours outside sRGB are cut to 0 or 1
 */
export function labToRGB(light,a,b){
 const fy=(light+16)/116,xyz=[fy+a/500,fy,fy-b/200].map((f,k)=>[.95047,1,1.08883][k]*(f>6/29?f**3:3*(6/29)**2*(f-4/29)))
 const [x,y,z]=xyz
 const linear=[3.2404542*x-1.5371385*y-.4985314*z,-.969266*x+1.8760108*y+.041556*z,.0556434*x-.2040259*y+1.0572252*z].map(c=>min(1,max(0,c)))
 return {linear,hex:'#'+linear.map(c=>round(255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055)).toString(16).padStart(2,'0')).join('').toUpperCase()}
}

/** Turn an sRGB text such as #C6ABA2 into linear RGB.
 * @param {string} hex - colour text [none]
 * @returns {number[]} linear red, green, blue [0-1]
 * @equation standard sRGB curve, inverted
 * @source IEC 61966-2-1
 * @limits six hex digits only
 */
export function hexToLinear(hex){
/** Turns one pair of hex digits into linear light.
 * @param {number} i - place of the pair in the text [index]
 * @returns {number} linear light, 0 to 1 [none]
 * @equation standard sRGB curve, inverted
 * @source IEC 61966-2-1
 * @limits none
 */
 return [1,3,5].map(i=>{
  const c=parseInt(hex.slice(i,i+2),16)/255
  return c<=.04045?c/12.92:((c+.055)/1.055)**2.4
 })
}

// Reads the scalp surface and its layers at one point. Shared by every shape.
// The normal uses a difference across 0.04 rad, twice the step of the shell
// grid in lab/grid.js, so the small facets of that grid do not show.
/** Build a reader for the skin point, outward normal and layer depths at (u, v).
 * @param {function} surface - (u, v, out) writes the skin point [rad, mm]
 * @param {function} tissueAt - (u, v, settings) gives layer thickness by name, may be null [mm]
 * @param {object} settings - scalp settings passed on to tissueAt [none]
 * @returns {function} (u, v) => {point, normal, bounds, neck}; bounds are depths of the nine lower layer faces [mm], neck is the part of the muscle that belongs to the neck [ratio]
 * @equation normal = Pu x Pv from central differences; bounds = running sum of thickness
 * @source surface from lab/grid.js; thickness from lab/scalp/regions.js
 * @limits normals are smoothed over 0.04 rad (about 3.7 mm)
 */
export function siteReader(surface,tissueAt,settings){
 const a=[0,0,0],b=[0,0,0],h=.02
/** Reads point, normal and layer depths at one place.
 * @param {number} u - side angle [rad]
 * @param {number} v - front to back angle [rad]
 * @returns {object} {point [mm], normal [none], bounds [mm], neck [ratio]}
 * @equation normal = Pu x Pv
 * @source see siteReader
 * @limits see siteReader
 */
 return (u,v)=>{
  const point=[0,0,0]
  surface(u,v,point)
  surface(u+h,v,a);surface(u-h,v,b)
  const pu=[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
  surface(u,v+h,a);surface(u,v-h,b)
  const pv=[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
  const normal=[pu[1]*pv[2]-pu[2]*pv[1],pu[2]*pv[0]-pu[0]*pv[2],pu[0]*pv[1]-pu[1]*pv[0]],size=hypot(...normal)
  for(let k=0;k<3;k++)normal[k]/=size
  const bounds=new Float64Array(9)
  let neck=0
  if(tissueAt){
   const tissue=tissueAt(u,v,settings)
   let sum=0
   neck=tissue.neck??0 // not a limit: a head without these tables has no neck
   for(let k=0;k<9;k++){
    const mm=tissue[layerOrder[k]]
    if(!(mm>=0))throw Error('tissueAt gave no thickness for '+layerOrder[k])
    bounds[k]=sum+=mm
   }
  }
  return {point,normal,bounds,neck}
 }
}

/** Collect points and triangles, then hand them over as typed arrays.
 * @returns {object} {add, triangle, count, arrays} [none]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
function collector(){
 const position=[],normal=[],uv=[],colour=[],level=[],cut=[],near=[],far=[],index=[]
 return {
/** Adds one point.
 * @param {number[]} p - place [mm]
 * @param {number[]} n - unit normal [none]
 * @param {number[]} at - scalp coordinates [rad]
 * @param {number[]} rgb - linear colour [none]
 * @param {number} layer - layer number plus the share of the layer above the point [none]
 * @param {number[]} plane - distance along the cut, across it, and depth [mm]
 * @param {Float64Array} bounds - depths of the nine lower layer faces [mm]
 * @returns {number} number of the new point [index]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
  add(p,n,at,rgb,layer,plane,bounds){
   position.push(...p);normal.push(...n);uv.push(...at);colour.push(...rgb);level.push(layer)
   cut.push(...plane);near.push(bounds[1],bounds[2],bounds[3],bounds[4]);far.push(bounds[5],bounds[6],bounds[7],bounds[8])
   return position.length/3-1
  },
/** Adds one triangle.
 * @param {number} a - first point [index]
 * @param {number} b - second point [index]
 * @param {number} c - third point [index]
 * @returns nothing
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
  triangle(a,b,c){index.push(a,b,c)},
/** Counts the points so far.
 * @returns {number} number of points [count]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
  get count(){return position.length/3},
/** Hands everything over as typed arrays.
 * @returns {object} typed arrays by name [mm, none]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
  arrays(){
   return {position:new Float32Array(position),normal:new Float32Array(normal),uv:new Float32Array(uv),
    colour:new Float32Array(colour),level:new Float32Array(level),cut:new Float32Array(cut),
    near:new Float32Array(near),far:new Float32Array(far),index:new Uint32Array(index)}
  }
 }
}

/** Skin surface over one box of the scalp, as a grid.
 * @param {object} options - what to build [none]
 * @param {function} options.surface - (u, v, out) writes the skin point [rad, mm]
 * @param {number[]} options.box - middle u, middle v, width, height [rad]
 * @param {number} [options.step=.7] - spacing of the grid [mm]
 * @param {object} [options.settings={}] - scalp settings, skinTone is used [L*]
 * @returns {object} {position, normal, uv, index, colour, level, nu, nv}; uv holds scalp coordinates [mm, rad]
 * @equation none, samples surface(u, v)
 * @source lab/grid.js
 * @limits straight between grid points, step 0.7 mm by default
 */
export function skinPatch({surface,box,step=.7,settings={}}){
 const [u0,v0,w,h]=[box[0],box[1],abs(box[2]),abs(box[3])],read=siteReader(surface,null,settings)
 const centre=read(u0,v0).point,reach=hypot(centre[0],centre[1]-8,centre[2]-53)
 const nu=max(2,ceil(w*reach/step)+1),nv=max(2,ceil(h*reach*cos(u0)/step)+1)
 const rgb=skinColour(settings.skinTone??30).linear,out=collector(),none=new Float64Array(9)
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
  const u=u0+w*(i/(nu-1)-.5),v=v0+h*(j/(nv-1)-.5),{point,normal}=read(u,v)
  const k=out.add(point,normal,[u,v],rgb,0,[u*reach,v*reach,0],none)
  if(i&&j){out.triangle(k-nu-1,k-nu,k);out.triangle(k-nu-1,k,k-1)}
 }
 return {...out.arrays(),nu,nv}
}

/** Place a straight cut on the scalp and turn millimetres along it into scalp angles.
 * @param {function} read - reader from siteReader [none]
 * @param {number[]} center - middle of the cut (u, v) [rad]
 * @param {number|string} axis - direction of the cut: 'side', 'front', or an angle from the u direction [rad]
 * @returns {object} {center, toUV, toMm, along, across, normal, point, angle}: the map (along, across) mm to (u, v) and back [mm, rad]
 * @equation du = (a cos t - b sin t)/r, dv = (a sin t + b cos t)/(r cos u)
 * @source derived from the map in lab/grid.js
 * @limits one factor for the whole window, see limits: cut-flat-map
 */
export function cutFrame(read,center,axis=0){
 const angle=axis==='side'?0:axis==='front'?PI/2:axis,site=read(...center),{point,normal}=site
 const r=hypot(point[0],point[1]-8,point[2]-53),c=cos(angle),s=sin(angle),k=1/(r*cos(center[0]))
/** Turns millimetres on the cut into scalp angles.
 * @param {number} a - along the cut [mm]
 * @param {number} b - across the cut [mm]
 * @returns {number[]} u and v [rad]
 * @equation du = (a cos t - b sin t)/r, dv = (a sin t + b cos t)/(r cos u)
 * @source derived from the map in lab/grid.js
 * @limits see limits: cut-flat-map
 */
 const toUV=(a,b)=>[center[0]+(a*c-b*s)/r,center[1]+(a*s+b*c)*k]
/** Turns scalp angles into millimetres on the cut.
 * @param {number} u - side angle [rad]
 * @param {number} v - front to back angle [rad]
 * @returns {number[]} along and across [mm]
 * @equation inverse of toUV
 * @source derived from the map in lab/grid.js
 * @limits see limits: cut-flat-map
 */
 const toMm=(u,v)=>{
  const x=(u-center[0])*r,y=(v-center[1])/k
  return [x*c+y*s,-x*s+y*c]
 }
/** Finds the direction in space of one step on the cut.
 * @param {number} a - along the cut [mm]
 * @param {number} b - across the cut [mm]
 * @returns {number[]} unit vector [none]
 * @equation difference of two skin points, made 1 long
 * @source none, geometry
 * @limits none
 */
 const unit=(a,b)=>{
  const p=read(...toUV(a,b)).point,q=read(...toUV(-a,-b)).point,d=p.map((x,i)=>x-q[i]),size=hypot(...d)
  return d.map(x=>x/size)
 }
 return {center,angle,toUV,toMm,point,normal,along:unit(1,0),across:unit(0,1),
  matrix:[r*c,r*s,-s*r,c*r].map((x,i)=>i%2?x*cos(center[0]):x)}
}

/** Build one upright cut face that shows the layers, along a line on the scalp.
 * @param {object} out - collector that receives the points [none]
 * @param {function} read - reader from siteReader [none]
 * @param {object[]} line - points {uv, a, floor}: scalp place [rad], distance along the line [mm], depth where the face ends [mm]
 * @param {number[]} toward - rough direction the face looks at [none]
 * @param {object} rgb - colour of each layer, linear [0-1]
 * @returns {number} number of points added [none]
 * @equation point = skin point - depth x normal
 * @source layer order and thickness: 01-layers
 * @limits layer borders are straight here, the shader makes them wavy
 */
function addWall(out,read,line,toward,rgb){
 const sites=line.map(({uv})=>read(...uv)),start=out.count
/** Finds the outward direction of the cut face at one point of the line.
 * @param {object} site - point, normal and bounds [mm, none]
 * @param {number} i - number of the point [index]
 * @returns {number[]} unit normal [none]
 * @equation line direction x skin normal
 * @source none, geometry
 * @limits none
 */
 const normals=sites.map((site,i)=>{
  const p=sites[max(0,i-1)].point,q=sites[min(sites.length-1,i+1)].point,n=site.normal // not a limit: the first and last point have one neighbour only
  const t=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],face=[t[1]*n[2]-t[2]*n[1],t[2]*n[0]-t[0]*n[2],t[0]*n[1]-t[1]*n[0]]
  const sign=(face[0]*toward[0]+face[1]*toward[1]+face[2]*toward[2]<0?-1:1)/hypot(...face)
  return face.map(x=>x*sign)
 })
 const rows=18
 for(let i=0;i<line.length;i++){
  const {point,normal,bounds}=sites[i],{uv,a,floor:end}=line[i]
  for(let row=0;row<rows;row++){
   const layer=row>>1,edge=row&1?bounds[layer]:layer?bounds[layer-1]:0,depth=min(edge,end) // not a limit: the face ends where the floor begins
   out.add(point.map((x,k)=>x-normal[k]*depth),normals[i],uv,rgb[layerOrder[layer]],layer+(row&1?.999:0),[a,depth,depth],bounds)
  }
 }
 // Winding follows the wanted direction, so the front side is the open side.
 const p=sites[0].point,q=sites[1].point,n=sites[0].normal,f=normals[0]
 const t=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],along=(t[1]*-n[2]-t[2]*-n[1])*f[0]+(t[2]*-n[0]-t[0]*-n[2])*f[1]+(t[0]*-n[1]-t[1]*-n[0])*f[2]>0
 for(let i=0;i+1<line.length;i++)for(let row=0;row<rows;row+=2){
  const k=start+i*rows+row,l=k+rows
  if(along){out.triangle(k,l,k+1);out.triangle(l,l+1,k+1)}
  else{out.triangle(k,k+1,l);out.triangle(l,k+1,l+1)}
 }
 return out.count-start
}

/** Linear colour of each layer for a skin tone.
 * @param {object} settings - scalp settings, skinTone is used [L*]
 * @returns {object} layer: linear RGB [0-1]
 * @equation outer skin = 0.62 x the skin colour, other layers from layerLook
 * @source 08-C25: pigment lies through the whole outer skin, darkest at its base
 * @limits the factor 0.62 is an assumption
 */
export function layerColours(settings={}){
 const rgb=Object.fromEntries(layerOrder.map(name=>[name,hexToLinear(layerLook[name].colour)]))
 rgb.epidermis=skinColour(settings.skinTone??30).linear.map(x=>.62*x)
 return rgb
}

// The floor of the window rises from the bone to the skin in steps. Each step
// lies just inside the top of one layer, so that layer is seen from above.
/** Steps of the floor of the window, from the cut face to the front edge.
 * @type {object[]} layer and the share of the length where its step ends [none]
 * @equation none, table
 * @source none, a display choice
 * @limits see limits: cut-floor
 */
const steps=[{layer:'skull',until:.38},{layer:'lining',until:.48},{layer:'galea',until:.62},{layer:'fat',until:.82},{layer:'dermis',until:1}]

/** Depth of the stepped floor at a distance in front of the cut face.
 * @param {Float64Array} bounds - depths of the nine lower layer faces [mm]
 * @param {number} t - 0 at the cut face, 1 at the front edge [none]
 * @returns {number} depth of the floor below the skin [mm]
 * @equation piecewise flat with short smooth ramps; the last step rises to the skin
 * @source none, a display choice
 * @limits see limits: cut-floor
 */
export function floorDepth(bounds,t){
/** Depth just inside the top of a layer.
 * @param {string} name - layer key [none]
 * @returns {number} depth [mm]
 * @equation upper face + min(0.06 mm, a quarter of the layer)
 * @source none, a display choice
 * @limits see limits: cut-floor
 */
 const top=name=>{const k=layerOrder.indexOf(name);return (k?bounds[k-1]:0)+min(.06,.25*(bounds[k]-(k?bounds[k-1]:0)))}
 let depth=top('skull')
 for(let k=0;k<steps.length;k++){
  const from=steps[k].until,next=steps[k+1]?top(steps[k+1].layer):0,width=next?.035:.012,x=min(1,max(0,(t-from+width)/width))
  if(next)depth+=(min(depth,next)-depth)*x*x*(3-2*x)
  else depth*=1-x*x*(3-2*x)
 }
 return depth
}

/** Cut the scalp open: a window in the head or a free block, with roots, labels and the opening for the skin shader.
 * @param {object} options - what to cut [none]
 * @param {function} options.surface - (u, v, out) writes the skin point [rad, mm]
 * @param {function} options.tissueAt - (u, v, settings) gives layer thickness by name [mm]
 * @param {object} [options.settings={}] - scalp settings [none]
 * @param {object|object[]} [options.records=null] - root records of one section, or a list of them when the window reaches over several; null for no roots [none]
 * @param {function} [options.path=null] - (records, k) gives the curve of a root [mm]
 * @param {number[]} [options.center=[0,0]] - middle of the cut face, u and v [rad]
 * @param {string} [options.axis='side'] - 'side', 'front', or an angle from the u direction [rad]
 * @param {number} [options.halfWidth=18] - half the length of the cut [mm]
 * @param {number} [options.depth=22] - how far the opening reaches in front of the cut face [mm]
 * @param {string} [options.style='window'] - 'window' in the head or free 'block' [none]
 * @param {number[]} [options.box=null] - section box for a block, u, v, width, height [rad]
 * @param {number} [options.step=.6] - spacing of the grids [mm]
 * @param {number} [options.roots=80] - largest number of standing roots [count]
 * @param {number[]} [options.band=[.9,.1]] - roots this far in front of and behind the cut stand free [mm]
 * @param {number} [options.seed=1] - seed for the glands [none]
 * @param {number[]} [options.seeds=null] - seed for the glands of each section in `records`, from `glandSeed`; null counts up from `seed` [none]
 * @param {boolean} [options.steps=true] - true: the floor of a window rises to the skin in steps, one for each layer; false: it is the bone up to an upright front wall [none]
 * @returns {object} {tissue, skin, roots, labels, frame, opening, removes}: arrays of the cut faces, the skin on a block, the standing roots, text labels with points, and the test for hairs that must be hidden [mm]
 * @equation point = skin point - depth x normal
 * @source thickness: 01-layers through tissueAt; root shape: 03-follicle through the path function
 * @limits see limits: cut-floor, cut-flat-map, root-band, root-count
 */
export function cutaway({surface,tissueAt,settings={},records=null,path=null,center=[0,0],axis='side',halfWidth=18,depth=22,
 style='window',box=null,step=.6,roots=80,band=[.9,.1],seed=1,seeds=null,steps=true}){
 const read=siteReader(surface,tissueAt,settings),frame=cutFrame(read,center,axis),out=collector(),rgb=layerColours(settings)
 const {toUV,toMm,along,across}=frame,back=across.map(x=>-x),n=max(2,ceil(2*halfWidth/step)+1),m=max(2,ceil(depth/step)+1)
 let skin=null
 if(style==='block'){
  // A free block: four faces down through the whole bone, a flat underside, skin on top.
  const corners=box?[[box[0]-abs(box[2])/2,box[1]-abs(box[3])/2],[box[0]+abs(box[2])/2,box[1]-abs(box[3])/2],[box[0]+abs(box[2])/2,box[1]+abs(box[3])/2],[box[0]-abs(box[2])/2,box[1]+abs(box[3])/2]]
   :[toUV(-halfWidth,0),toUV(halfWidth,0),toUV(halfWidth,depth),toUV(-halfWidth,depth)]
  const middle=read(corners.reduce((s,c)=>s+c[0]/4,0),corners.reduce((s,c)=>s+c[1]/4,0)).point
  for(let side=0;side<4;side++){
   const p=corners[side],q=corners[(side+1)%4],a=read(...p).point,b=read(...q).point,count=max(2,ceil(hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])/step)+1),line=[]
   let walked=side*100
   for(let i=0;i<count;i++){
    const uv=[p[0]+(q[0]-p[0])*i/(count-1),p[1]+(q[1]-p[1])*i/(count-1)]
    if(i){const x=read(...uv).point,y=read(...line[i-1].uv).point;walked+=hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2])}
    line.push({uv,a:walked,floor:Infinity})
   }
   addWall(out,read,line,[(a[0]+b[0])/2-middle[0],(a[1]+b[1])/2-middle[1],(a[2]+b[2])/2-middle[2]],rgb)
  }
  const cells=12
  for(let j=0;j<=cells;j++)for(let i=0;i<=cells;i++){
   const s=i/cells,t=j/cells
/** Mixes one coordinate of the four corners.
 * @param {number} k - 0 for u, 1 for v [index]
 * @returns {number} the coordinate at this place [rad]
 * @equation bilinear mix
 * @source none, geometry
 * @limits none
 */
   const mix=k=>(1-t)*((1-s)*corners[0][k]+s*corners[1][k])+t*((1-s)*corners[3][k]+s*corners[2][k])
   const uv=[mix(0),mix(1)],{point,normal,bounds}=read(...uv),k=out.add(point.map((x,a)=>x-normal[a]*bounds[8]),normal.map(x=>-x),uv,rgb.skull,8.5,[40*s,40*t,bounds[8]],bounds)
   if(i&&j){out.triangle(k-cells-2,k,k-cells-1);out.triangle(k-cells-2,k-1,k)}
  }
  if(box)skin=skinPatch({surface,box,step,settings})
  else skin=ruledSkin(read,corners,step,rgb,settings)
 }else{
  const face=[]
/** Depth of the floor at one place.
 * @param {number[]} uv - scalp place [rad]
 * @param {number} t - 0 at the cut face, 1 at the front edge [none]
 * @returns {number} depth [mm]
 * @equation see floorDepth; without steps the depth at the cut face everywhere
 * @source none, a display choice
 * @limits see limits: cut-floor
 */
  const floorOf=(uv,t)=>floorDepth(read(...uv).bounds,steps?t:0)
  for(let i=0;i<n;i++){const a=halfWidth*(2*i/(n-1)-1),uv=toUV(a,0);face.push({uv,a,floor:floorOf(uv,0)+.3})}
  addWall(out,read,face,back,rgb)
  for(const side of [-1,1]){
   const line=[]
   for(let j=0;j<m;j++){const t=j/(m-1),uv=toUV(side*halfWidth,-t*depth);line.push({uv,a:200*side+t*depth,floor:floorOf(uv,t)+.3})}
   addWall(out,read,line,along.map(x=>-side*x),rgb)
  }
  if(!steps){
   const line=[]
   for(let i=0;i<n;i++){const a=halfWidth*(2*i/(n-1)-1),uv=toUV(a,-depth);line.push({uv,a:a+400,floor:floorOf(uv,1)+.3})}
   addWall(out,read,line,across,rgb)
  }
  // Finer rows across the steps, so each riser stays crisp.
  const across0=[],rows=(steps?4:1)*(m-1)
  for(let j=0;j<=rows;j++)across0.push(j/rows)
  const points=[]
  for(const t of across0)for(let i=0;i<n;i++){
   const a=halfWidth*(2*i/(n-1)-1),uv=toUV(a,-t*depth),{point,normal,bounds}=read(...uv),d=floorDepth(bounds,steps?t:0)
   points.push({p:point.map((x,k)=>x-normal[k]*d),uv,a,b:-t*depth,d,bounds,normal})
  }
  for(let j=0;j<across0.length;j++)for(let i=0;i<n;i++){
   const at=points[j*n+i],l=points[j*n+max(0,i-1)].p,r=points[j*n+min(n-1,i+1)].p,f=points[max(0,j-1)*n+i].p,b=points[min(across0.length-1,j+1)*n+i].p
   const s=[r[0]-l[0],r[1]-l[1],r[2]-l[2]],t=[f[0]-b[0],f[1]-b[1],f[2]-b[2]],c=[s[1]*t[2]-s[2]*t[1],s[2]*t[0]-s[0]*t[2],s[0]*t[1]-s[1]*t[0]],size=hypot(...c)
   let layer=0
   while(layer<8&&at.bounds[layer]<=at.d)layer++
   const top=layer?at.bounds[layer-1]:0,k=out.add(at.p,c.map(x=>x/size),at.uv,rgb[layerOrder[layer]],layer+min(.999,(at.d-top)/max(1e-6,at.bounds[layer]-top)),[at.a,at.b,at.d],at.bounds)
   if(i&&j){out.triangle(k-n-1,k-1,k);out.triangle(k-n-1,k,k-n)}
  }
  addRim(out,read,frame,halfWidth,depth,n,m,rgb,steps)
 }
 // Hairs over the opening are hidden, except those whose root stands in it.
/** Tells whether a hair must be hidden because the skin under it is gone.
 * @param {number} u - side angle of its opening [rad]
 * @param {number} v - front to back angle of its opening [rad]
 * @returns {boolean} true when hidden
 * @equation |a| < half width and -depth < b < -band
 * @source none, geometry
 * @limits see limits: root-band
 */
 const removes=(u,v)=>{
  if(style==='block')return false
  const [a,b]=toMm(u,v)
  return abs(a)<halfWidth&&b<0&&b>-depth&&!(b>-band[0]&&abs(a)<halfWidth-.3)
 }
 return {tissue:out.arrays(),skin,frame,style,removes,
  opening:style==='window'?{center:[...center],matrix:frame.matrix,halfWidth,depth}:null,
  roots:records&&path?standingRoots({sets:[records].flat(),path,frame,halfWidth,band:style==='block'?[-.05,.9]:[-band[0],band[1]],style,maximum:roots,seeds:seeds??[records].flat().map((_,s)=>seed+s)}):null,
  labels:cutLabels(read,frame,halfWidth)}
}

/** Skin on a free block whose corners are not a (u, v) box.
 * @param {function} read - reader from siteReader [none]
 * @param {number[][]} corners - four corners (u, v) in order [rad]
 * @param {number} step - grid spacing [mm]
 * @param {object} rgb - layer colours, not used for the skin itself [0-1]
 * @param {object} settings - scalp settings, skinTone is used [L*]
 * @returns {object} arrays as in skinPatch [mm]
 * @equation bilinear between the four corners in (u, v)
 * @source none, geometry
 * @limits same as skinPatch
 */
function ruledSkin(read,corners,step,rgb,settings){
 const p=corners.map(c=>read(...c).point)
/** Distance between two corners.
 * @param {number} a - first corner [index]
 * @param {number} b - second corner [index]
 * @returns {number} distance [mm]
 * @equation straight line
 * @source none, geometry
 * @limits none
 */
 const length=(a,b)=>hypot(p[a][0]-p[b][0],p[a][1]-p[b][1],p[a][2]-p[b][2])
 const nu=max(2,ceil(max(length(0,1),length(2,3))/step)+1),nv=max(2,ceil(max(length(1,2),length(3,0))/step)+1)
 const out=collector(),colour=skinColour(settings.skinTone??30).linear,none=new Float64Array(9),q=corners
 const flip=((q[1][0]-q[0][0])*(q[3][1]-q[0][1])-(q[1][1]-q[0][1])*(q[3][0]-q[0][0]))<0
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
  const s=i/(nu-1),t=j/(nv-1),at=[0,1].map(k=>(1-t)*((1-s)*q[0][k]+s*q[1][k])+t*((1-s)*q[3][k]+s*q[2][k]))
  const {point,normal}=read(...at),k=out.add(point,normal,at,colour,0,[0,0,0],none)
  if(i&&j){
   if(flip){out.triangle(k-nu-1,k,k-nu);out.triangle(k-nu-1,k-1,k)}
   else{out.triangle(k-nu-1,k-nu,k);out.triangle(k-nu-1,k,k-1)}
  }
 }
 return {...out.arrays(),nu,nv}
}

/** Text labels with the point each one belongs to, one per layer that exists there.
 * @param {function} read - reader from siteReader [none]
 * @param {object} frame - frame from cutFrame [mm]
 * @param {number} halfWidth - half the length of the cut [mm]
 * @returns {object[]} {layer, title, words, thicknessMm, depthMm, point} [mm]
 * @equation none, middle of each layer near the end of the cut face
 * @source thickness: 01-layers through tissueAt
 * @limits thickness is the value at the label, it changes along the cut
 */
function cutLabels(read,frame,halfWidth){
 const {point,normal,bounds,neck}=read(...frame.toUV(.86*halfWidth,0))
 return labelsAt(point,normal,bounds,neck)
}

/** Names, thickness and places of all layers under one point of the skin.
 * @param {number[]} point - point on the skin [mm]
 * @param {number[]} normal - outward unit normal [none]
 * @param {Float64Array} bounds - depths of the nine lower layer faces [mm]
 * @param {number} neck - part of the muscle that belongs to the neck [ratio]
 * @returns {object[]} {layer, title, words, thicknessMm, depthMm, point} from the skin down [mm]
 * @equation middle of the layer
 * @source 01-layers names
 * @limits see limits: thin-label, two-muscles
 */
function labelsAt(point,normal,bounds,neck){
/** Makes the label of one layer.
 * @param {string} layer - layer key [none]
 * @param {number} k - its place in the order [index]
 * @returns {object[]} one label, or none when the layer is missing here
 * @equation middle of the layer
 * @source see cutLabels
 * @limits see cutLabels
 */
 return layerOrder.flatMap((layer,k)=>{
  const top=k?bounds[k-1]:0,thick=bounds[k]-top // not a limit: the first layer starts at the skin
  if(thick<(layer==='muscle'?.5:.01))return []
  const depth=layer==='skull'?top+min(.5,thick/2):top+thick/2,{title,words}=layer==='muscle'&&neck>.5?neckMuscle:layerLook[layer] // not a limit: the bone label sits near its surface so it stays in view
  return [{layer,title,words,thicknessMm:thick,depthMm:depth,point:point.map((x,i)=>x-normal[i]*depth)}]
 })
}

/** A free block of scalp under one or more sections: skin on top, cut faces down through the bone, roots lying in the faces.
 * @param {object} options - what to build [none]
 * @param {function} options.surface - (u, v, out) => point on the skin [mm]
 * @param {function} options.tissueAt - (u, v, settings) => thickness of every layer [mm]
 * @param {object} [options.settings={}] - scalp settings [units in settings.js]
 * @param {number[]} options.box - middle u, middle v, width, height of the section [rad]
 * @param {boolean[]} [options.open=[true,true,true,true]] - which sides are cut: front, side of larger u, back, side of smaller u [none]
 * @param {object} [options.records=null] - root records of the hairs in this section [mm, deg]
 * @param {function} [options.path=null] - folliclePath [mm]
 * @param {number} [options.step=.5] - distance between points along a cut face [mm]
 * @param {number} [options.fine=.35] - distance between points of the skin [mm]
 * @param {number} [options.band=.45] - roots that open closer than this to a cut face are laid into it [mm]
 * @param {number} [options.maximum=160] - most roots drawn [count]
 * @param {number} [options.seed=1] - seed of the draw for glands [none]
 * @returns {object} {tissue, skin, roots, labels, skipped}: arrays for the cut faces, the skin and the roots (null without records), the layer names on the front face, and how many roots were left out [mm]
 * @equation face through the edge of the box along the skin normal; a root is moved onto the face and its distance from it is multiplied by 0.25
 * @source layers: 01-layers; roots: 03-follicle
 * @limits see limits: block-roots, block-floor
 */
export function block({surface,tissueAt,settings={},box,open=[true,true,true,true],records=null,path=null,step=.5,fine=.35,band=.45,maximum=160,seed=1}){
 const read=siteReader(surface,tissueAt,settings),out=collector(),rgb=layerColours(settings),half=[abs(box[2])/2,abs(box[3])/2]
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>[box[0]+x*half[0],box[1]+y*half[1]]),middle=read(box[0],box[1]).point,found=[]
 let left=0
 for(let side=0;side<4;side++){
  if(!open[side])continue
  const p=corners[side],q=corners[(side+1)%4],a=read(...p).point,b=read(...q).point,count=max(2,ceil(hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])/step)+1),line=[]
  let walked=side*1000+fromMiddle(read,p,side)
  for(let i=0;i<count;i++){
   const uv=[p[0]+(q[0]-p[0])*i/(count-1),p[1]+(q[1]-p[1])*i/(count-1)]
   if(i){const x=read(...uv).point,y=read(...line[i-1].uv).point;walked+=hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2])}
   line.push({uv,a:walked,floor:Infinity})
  }
  addWall(out,read,line,[0,1,2].map(k=>(a[k]+b[k])/2-middle[k]),rgb)
  if(!records||!path)continue
  // Roots that open close to this side, nearest first.
  const across=side%2 // not a limit: 0 for the front and back side, 1 for the two others
  for(let k=0;k<records.count;k++){
   if(records.phase?.[k]===4)continue
   const at=[records.u[k],records.v[k]],edge=across?p[0]:p[1],other=across?1:0
   const on=at.slice();on[across?0:1]=edge
   if(abs(at[other]-box[other])>half[other])continue
   const site=read(...on),pore=[records.position[3*k],records.position[3*k+1],records.position[3*k+2]],gap=hypot(site.point[0]-pore[0],site.point[1]-pore[1],site.point[2]-pore[2])
   if(gap<band)found.push({k,gap,side,on,site})
  }
 }
 const cells=12
 for(let j=0;j<=cells;j++)for(let i=0;i<=cells;i++){
  const s=i/cells,t=j/cells,uv=[box[0]+(2*s-1)*half[0],box[1]+(2*t-1)*half[1]],{point,normal,bounds}=read(...uv)
  const k=out.add(point.map((x,a)=>x-normal[a]*bounds[8]),normal.map(x=>-x),uv,rgb.skull,8.5,[40*s,40*t,bounds[8]],bounds)
  if(i&&j){out.triangle(k-cells-2,k,k-cells-1);out.triangle(k-cells-2,k-1,k)}
 }
 let roots=null
 if(records&&path){
  found.sort((a,b)=>a.gap-b.gap||a.k-b.k)
  const once=new Set(),chosen=found.filter(x=>!once.has(x.k)&&once.add(x.k)).slice(0,maximum),place=new Map(chosen.map(x=>[x.k,x]))
  left=once.size-chosen.length
  // Copies of the records with each opening moved onto its cut face. Glands and muscles lean along the face.
  const moved={...records,position:Float64Array.from(records.position),normal:Float32Array.from(records.normal)},lean=Float32Array.from(records.bend)
  // The two cut faces that meet each side at its corners, as planes.
  const beside=corners.map((_,side)=>[[side,(side+3)%4],[(side+1)%4,(side+1)%4]].filter(([,next])=>open[next]).map(([corner,next])=>({point:read(...corners[corner]).point,out:outwardOf(read,corners[corner],next,box)})))
  for(const {k,on,site,side} of chosen){
   const toward=outwardOf(read,on,side,box)
   for(let a=0;a<3;a++){moved.position[3*k+a]=site.point[a]+.03*toward[a];moved.normal[3*k+a]=site.normal[a]}
   place.get(k).toward=toward
   const out=lean[3*k]*toward[0]+lean[3*k+1]*toward[1]+lean[3*k+2]*toward[2],flat=[0,1,2].map(a=>lean[3*k+a]-out*toward[a]),size=hypot(...flat)
   if(size>1e-6)for(let a=0;a<3;a++)lean[3*k+a]=flat[a]/size
  }
/** The path of a root, pressed towards the face it lies in.
 * @param {object} list - root records, not used: the bend of `moved` is the real one [mm]
 * @param {number} k - number of the hair [index]
 * @returns {object} path as folliclePath gives it [mm]
 * @equation distance from the face x 0.25
 * @source assumption, a display choice
 * @limits see limits: block-roots
 */
  const flat=(list,k)=>{
   const line=path(moved,k),{toward}=place.get(k),start=[0,1,2].map(a=>moved.position[3*k+a]),points=Float64Array.from(line.points)
   for(let i=0;i<points.length;i+=3){
    const far=(points[i]-start[0])*toward[0]+(points[i+1]-start[1])*toward[1]+(points[i+2]-start[2])*toward[2]
    for(let a=0;a<3;a++)points[i+a]-=.75*far*toward[a]
   }
   return {...line,points}
  }
/** How far a straight way from a root stays inside the block.
 * @param {number} k - number of the hair [index]
 * @param {number[]} from - start of the way [mm]
 * @param {number[]} way - its direction, unit vector [none]
 * @returns {number} length up to the first cut face beside its own one; Infinity when it meets none [mm]
 * @equation (c + 0.03 n - from) . n / (way . n), c = corner, n = direction out of the face
 * @source geometry
 * @limits see limits: block-roots
 */
  const room=(k,from,way)=>{
   let least=Infinity
   for(const {point,out} of beside[place.get(k).side]){
    const w=way[0]*out[0]+way[1]*out[1]+way[2]*out[2]
    if(w>1e-6)least=min(least,max(0,((point[0]-from[0])*out[0]+(point[1]-from[1])*out[1]+(point[2]-from[2])*out[2]+.03)/w)) // not a limit: a way that starts outside has no room
   }
   return least
  }
/** Cuts a point of a root off at the cut faces beside its own one.
 * @param {number} k - number of the hair [index]
 * @param {number[]} p - the point [mm]
 * @returns {number[]} the point, or its nearest place 0.03 mm in front of the face when it lies further out [mm]
 * @equation p - n max(0, (p - c) . n - 0.03)
 * @source geometry
 * @limits see limits: block-roots
 */
  const trim=(k,p)=>{
   for(const {point,out} of beside[place.get(k).side]){
    const far=(p[0]-point[0])*out[0]+(p[1]-point[1])*out[1]+(p[2]-point[2])*out[2]-.03
    if(far>0)p=p.map((x,a)=>x-far*out[a])
   }
   return p
  }
  roots=follicleTubes({records:{...moved,bend:lean},hairs:chosen.map(x=>x.k),path:flat,maximum,seed,room,trim})
 }
 const face=open[0]?[box[0]+.72*half[0],box[1]-half[1]]:[box[0],box[1]],{point,normal,bounds,neck}=read(...face)
 return {tissue:out.arrays(),skin:skinPatch({surface,box,step:fine,settings}),roots,skipped:left,labels:labelsAt(point,normal,bounds,neck)}
}

/** Length of the way from the middle line of the head to the start of a cut face,
 * so the pattern goes on where two blocks meet.
 * @param {function} read - see siteReader [none]
 * @param {number[]} start - first place of the face [rad]
 * @param {number} side - 0 front, 1 larger u, 2 back, 3 smaller u [none]
 * @returns {number} length, with the sign that makes it grow along the face [mm]
 * @equation sum of straight steps of at most 0.02 rad along the line of the face
 * @source none, geometry
 * @limits none
 */
function fromMiddle(read,start,side){
 const k=side%2,count=max(1,ceil(abs(start[k])/.02)) // not a limit: a face that starts in the middle has no way to walk
 let sum=0,last=null
 for(let i=0;i<=count;i++){
  const at=start.slice();at[k]=start[k]*i/count
  const {point}=read(...at)
  if(last)sum+=hypot(point[0]-last[0],point[1]-last[1],point[2]-last[2])
  last=point
 }
 return sum*(start[k]<0?-1:1)*(side<2?1:-1)
}

/** Direction that leads out of a block at one of its sides.
 * @param {function} read - see siteReader [none]
 * @param {number[]} at - place on the edge [rad]
 * @param {number} side - 0 front, 1 larger u, 2 back, 3 smaller u [none]
 * @param {number[]} box - middle and size of the block [rad]
 * @returns {number[]} unit vector in the skin, away from the block [none]
 * @equation difference of the skin on both sides of the edge, without its part along the normal
 * @source none, geometry
 * @limits none
 */
function outwardOf(read,at,side,box){
 const h=.01,step=side===0?[0,-h]:side===1?[h,0]:side===2?[0,h]:[-h,0],a=read(at[0]+step[0],at[1]+step[1]).point,b=read(at[0]-step[0],at[1]-step[1]).point,{normal}=read(...at)
 const d=a.map((x,k)=>x-b[k]),n=d[0]*normal[0]+d[1]*normal[1]+d[2]*normal[2],flat=d.map((x,k)=>x-n*normal[k]),size=hypot(...flat)
 if(!(size>0))throw Error('a side of the block at '+box+' has no direction')
 return flat.map(x=>x/size)
}

/** Hairs whose opening lies close to the cut face, nearest first.
 * @param {object} records - root records {count, u, v} [rad]
 * @param {object} frame - frame from cutFrame [mm]
 * @param {number} halfWidth - half the length of the cut [mm]
 * @param {number[]} band - smallest and largest distance across the cut [mm]
 * @param {string} style - 'window' or 'block' [none]
 * @returns {number[]} hair numbers [none]
 * @equation none, sorts by distance to the face
 * @source none, a display choice
 * @limits see limits: root-band
 */
export function rootsNear(records,frame,halfWidth,band,style='window'){return rootsByDistance(records,frame,halfWidth,band,style).map(x=>x[1])}

/** The same hairs together with their distance to the cut.
 * @param {object} records - root records {count, u, v} [rad]
 * @param {object} frame - frame from cutFrame [mm]
 * @param {number} halfWidth - half the length of the cut [mm]
 * @param {number[]} band - smallest and largest distance across the cut [mm]
 * @param {string} style - 'window' or 'block' [none]
 * @returns {number[][]} rows of distance [mm] and hair number, nearest first
 * @equation distance |b|, or |b + 0.25 mm| in a window, so roots just in front of the face come first
 * @source none, a display choice
 * @limits see limits: root-band
 */
function rootsByDistance(records,frame,halfWidth,band,style){
 const found=[]
 for(let k=0;k<records.count;k++){
  const [a,b]=frame.toMm(records.u[k],records.v[k])
  if(abs(a)<halfWidth-.3&&b>band[0]&&b<band[1])found.push([style==='block'?abs(b):abs(b+.25),k])
 }
 return found.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
}

/** Number that the glands of one section are drawn from. A hair keeps its glands in every view, whichever sections are shown with it.
 * @param {number[]} box - middle and size of the section: u, v, width, height [rad]
 * @param {number} [seed=1] - seed of the head [none]
 * @returns {number} whole number from 0 to 2^32 - 1 [none]
 * @equation 7919 round(10^4 u) + round(10^4 v) + seed, modulo 2^32
 * @source none, bookkeeping: no two sections have the same middle
 * @limits none
 */
export function glandSeed(box,seed=1){return Math.imul(7919,round(1e4*box[0]))+round(1e4*box[1])+seed>>>0}

/** Build the roots that stand in a cut, from one section or from several.
 * @param {object} options - what to build [none]
 * @param {object[]} options.sets - root records of each section [mm, rad]
 * @param {function} options.path - (records, k) gives the curve of a root [mm]
 * @param {object} options.frame - frame from cutFrame [mm]
 * @param {number} options.halfWidth - half the length of the cut [mm]
 * @param {number[]} options.band - smallest and largest distance across the cut [mm]
 * @param {string} options.style - 'window' or 'block' [none]
 * @param {number} options.maximum - largest number of roots over all sections [count]
 * @param {number[]} options.seeds - seed for the glands of each section [none]
 * @returns {object} arrays as in follicleTubes, joined, plus `owner`: number of the section of each root in `hairs` [index]
 * @equation none, joins the arrays and moves the point numbers on
 * @source none, bookkeeping
 * @limits see limits: root-count
 */
function standingRoots({sets,path,frame,halfWidth,band,style,maximum,seeds}){
 const found=sets.flatMap((records,s)=>rootsByDistance(records,frame,halfWidth,band,style).map(([far,k])=>[far,s,k])).sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2])
 const chosen=found.slice(0,maximum),parts=sets.map((records,s)=>follicleTubes({records,hairs:chosen.filter(x=>x[1]===s).map(x=>x[2]),path,maximum,seed:seeds[s]}))
 const joined={},total=parts.reduce((sum,part)=>sum+part.position.length/3,0)
 for(const [name,first] of Object.entries(parts[0])){
  if(!ArrayBuffer.isView(first))continue
  const all=new first.constructor(parts.reduce((sum,part)=>sum+part[name].length,0))
  let at=0,point=0
  for(const part of parts){
   all.set(name==='index'?part.index.map(x=>x+point):part[name],at)
   at+=part[name].length;point+=part.position.length/3
  }
  joined[name]=all
 }
 if(!(joined.position.length===3*total))throw Error('joined roots lost points')
 return {...joined,hairs:parts.flatMap(part=>part.hairs),owner:parts.flatMap((part,s)=>part.hairs.map(()=>s)),skipped:found.length-chosen.length}
}

/** Close the hairline gaps between the exact cut and the flat facets of the drawn head.
 * @param {object} out - collector that receives the points [none]
 * @param {function} read - reader from siteReader [none]
 * @param {object} frame - frame from cutFrame [mm]
 * @param {number} halfWidth - half the length of the cut [mm]
 * @param {number} depth - length of the opening in front of the cut face [mm]
 * @param {number} n - points along the cut [count]
 * @param {number} m - points across the cut [count]
 * @param {object} rgb - colour of each layer, linear [0-1]
 * @param {boolean} [steps=true] - whether the floor rises in steps, see cutaway [none]
 * @returns {number} number of points added [count]
 * @equation strip from the rim, 0.015 mm deep, over 0.16 mm deep at 0.3 mm to 0.2 mm deep at 1 mm outside; from there a hidden wall down to 0.3 mm under the floor
 * @source measured gap between drawn head and lab/grid.js surface: 0.15 mm and 0.07 mm to the two sides
 * @limits see limits: cut-skirt
 */
function addRim(out,read,frame,halfWidth,depth,n,m,rgb,steps=true){
 const ring=[],start=out.count,rows=5
 for(let i=0;i<n;i++)ring.push([halfWidth*(2*i/(n-1)-1),0,0,1])
 for(let j=0;j<m;j++)ring.push([halfWidth,-depth*j/(m-1),1,0])
 for(let i=0;i<n;i++)ring.push([halfWidth*(1-2*i/(n-1)),-depth,0,-1])
 for(let j=0;j<m;j++)ring.push([-halfWidth,-depth*(1-j/(m-1)),-1,0])
 for(const [a,b,da,db] of ring){
  const beside=frame.along.map((x,k)=>da*x+db*frame.across[k]),floor=floorDepth(read(...frame.toUV(a,b)).bounds,steps?-b/depth:0)+.3
  // The colour is that of 0.03 mm depth everywhere, so the strip is brown like the skin over it.
  for(const [far,deep,upright] of [[0,.015,false],[.3,.16,false],[1,.2,false],[1,.2,true],[1,floor,true]]){
   const uv=frame.toUV(a+da*far,b+db*far),{point,normal,bounds}=read(...uv)
   out.add(point.map((x,k)=>x-normal[k]*deep),upright?beside:normal,uv,rgb.epidermis,1.5,[a,.03,.03],bounds)
  }
 }
 for(let i=0;i<ring.length;i++)for(const row of [0,1,3]){
  const k=start+rows*i+row,l=start+rows*((i+1)%ring.length)+row
  // At a corner both rim points are the same, so one triangle is enough there.
  out.triangle(k,l+1,k+1)
  if(row||ring[i][2]===ring[(i+1)%ring.length][2])out.triangle(k,l,l+1)
 }
 return out.count-start
}

/** Outer radius of a root and radius of the hair in it, at a distance from the opening.
 * @param {number} s - distance below the opening along the root [mm]
 * @param {number} length - full length of the root [mm]
 * @param {number} hair - radius of the hair above the skin [mm]
 * @param {boolean} resting - true for a resting root, which ends in a club [none]
 * @returns {number[]} outer radius and hair radius [mm]
 * @equation smooth steps between measured widths
 * @source 03-follicle: opening 0.214 (W10), whole root 0.28 (W23), bulb 0.20 to 0.31 (W21, W28), sheaths 16, 65, 28 um (W24 to W26)
 * @limits see limits: root-profile
 */
export function follicleRadius(s,length,hair,resting=false){
/** Smooth step from 0 to 1.
 * @param {number} a - start [mm]
 * @param {number} b - end [mm]
 * @param {number} x - place [mm]
 * @returns {number} share, 0 to 1 [none]
 * @equation t t (3 - 2 t)
 * @source none, geometry
 * @limits see limits: root-profile
 */
 const ease=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
 const left=length-s,funnel=.107+.065,trunk=.14
 let outer=funnel+(trunk-funnel)*ease(0,.2*length,s),core=hair
 if(resting){
  outer*=.94+.06*ease(0,.5,left)
  core=hair*(1+.55*exp(-(((left-.33)/.13)**2)))
  if(left<.24)core=hair*max(0,(left-.16)/.08)
  outer*=sqrt(max(0,1-max(0,1-left/.2)**2))
  return [max(.004,outer),core]
 }
 outer+=(.112-trunk)*ease(.62,.34,left)
 outer+=(.17-.112)*ease(.33,.13,left)
 core+=(.082-hair)*ease(.42,.15,left)
 // Round lower end.
 if(left<.12)outer*=sqrt(max(0,1-(1-left/.12)**2))
 if(left<.05)core=0
 return [max(.004,outer),core]
}

/** Build the standing roots: funnel, sheath, bulb, oil gland and muscle.
 * @param {object} options - what to build [none]
 * @param {object} options.records - root records of one section [mm, um]
 * @param {number[]} options.hairs - hair numbers, nearest first [index]
 * @param {function} options.path - (records, k) gives the points from the opening to the bulb [mm]
 * @param {number} [options.maximum=80] - largest number of roots [count]
 * @param {number} [options.seed=1] - seed for the glands [none]
 * @param {number} [options.sides=14] - corners of each circle [count]
 * @param {number} [options.samples=52] - circles along each root [count]
 * @param {(function|null)} [options.room=null] - (k, from, way) gives how far a way from a root stays inside the piece, null when it ends nowhere [mm]
 * @param {(function|null)} [options.trim=null] - (k, point) gives the point where the piece still has it, null when it ends nowhere [mm]
 * @returns {object} {position, normal, offset, axis, along, core, part, colour, depth, index, hairs, skipped}: part 0 growing root, 1 gland, 2 muscle, 3 resting root; offset runs from the middle line to the point; depth is measured below the opening [mm]
 * @equation circles round the root curve, carried along without twisting
 * @source shapes and sizes: 03-follicle, see follicleRadius, glandLobes, muscleBand
 * @limits see limits: root-count, root-profile, gland-shape, muscle-shape
 */
export function follicleTubes({records,hairs,path,maximum=80,seed=1,sides=14,samples=52,room=null,trim=null}){
 const chosen=hairs.slice(0,maximum),position=[],normal=[],offset=[],axis=[],along=[],core=[],part=[],colour=[],below=[],index=[],seen=new Set()
 const paint={0:hexToLinear('#C9A58F'),1:hexToLinear('#E2CFA4'),2:hexToLinear('#A8604F'),3:hexToLinear('#C9A58F')}
/** Adds one point of a root, gland or muscle.
 * @param {number[]} p - place [mm]
 * @param {number[]} n - unit normal [none]
 * @param {number[]} o - from the middle line to the point [mm]
 * @param {number[]} t - direction of the middle line [none]
 * @param {number} s - distance from the opening [mm]
 * @param {number} rest - distance to the lower end [mm]
 * @param {number} c - radius of the hair inside [mm]
 * @param {number} kind - 0 growing root, 1 gland, 2 muscle, 3 resting root [none]
 * @returns {number} number of the new point [index]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
 const put=(p,n,o,t,s,rest,c,kind)=>{
  if(trim){const q=trim(now,p);o=o.map((x,a)=>x+q[a]-p[a]);p=q}
  position.push(...p);normal.push(...n);offset.push(...o);axis.push(...t);along.push(s,rest);core.push(c);part.push(kind);colour.push(...paint[kind])
  return position.length/3-1
 }
 let now=-1
 for(const k of chosen){
  now=k
  const line=resample(path(records,k),samples),{points,arc}=line,length=arc[samples-1],resting=records.phase?.[k]>=2
  const pore=[records.position[3*k],records.position[3*k+1],records.position[3*k+2]],up=[records.normal[3*k],records.normal[3*k+1],records.normal[3*k+2]]
  const hair=((records.wide?.[k]??98)+(records.thin?.[k]??58))/4000
  let side=[records.bend[3*k],records.bend[3*k+1],records.bend[3*k+2]]
  const lean=side.slice(),start=position.length/3
  for(let i=0;i<samples;i++){
   const t=tangentAt(points,i),d=side[0]*t[0]+side[1]*t[1]+side[2]*t[2]
   side=side.map((x,a)=>x-d*t[a]);const size=hypot(...side)||1;side=side.map(x=>x/size)
   const other=[t[1]*side[2]-t[2]*side[1],t[2]*side[0]-t[0]*side[2],t[0]*side[1]-t[1]*side[0]]
   const [r,c]=follicleRadius(arc[i],length,hair,resting),ahead=follicleRadius(min(length,arc[i]+.01),length,hair,resting)[0],behind=follicleRadius(max(0,arc[i]-.01),length,hair,resting)[0]
   const slope=(ahead-behind)/.02,size2=sqrt(1+slope*slope)
   for(let j=0;j<=sides;j++){
    const angle=2*PI*j/sides,o=side.map((x,a)=>(cos(angle)*x+sin(angle)*other[a])),n=o.map((x,a)=>(x-slope*t[a])/size2)
    const at=put(points[i].map((x,a)=>x+r*o[a]),n,o.map(x=>x*r),t,arc[i],length-arc[i],c,resting?3:0)
    if(i&&j){const w=sides+1;index.push(at-w-1,at-1,at,at-w-1,at,at-w)}
   }
  }
  if(!(position.length/3>start))throw Error('empty root')
/** Finds the point of the root at a share of its length.
 * @param {number} f - share of the length [none]
 * @returns {number[]} place [mm]
 * @equation nearest sample below
 * @source none, geometry
 * @limits none
 */
  const at=f=>{let i=0;while(i<samples-1&&arc[i]<f*length)i++;return points[i]}
  glandLobes(put,index,at(.33),lean,up,seed,k)
  const unit=records.unit?records.unit[k]:k
  if(!seen.has(unit)){
   seen.add(unit)
   const foot=at(.4)
   muscleBand(put,index,foot,pore,lean,up,room&&(way=>room(k,foot,way)))
  }
  for(let i=below.length;i<position.length/3;i++)below.push((pore[0]-position[3*i])*up[0]+(pore[1]-position[3*i+1])*up[1]+(pore[2]-position[3*i+2])*up[2])
 }
 return {position:new Float32Array(position),normal:new Float32Array(normal),offset:new Float32Array(offset),axis:new Float32Array(axis),
  along:new Float32Array(along),core:new Float32Array(core),part:new Float32Array(part),colour:new Float32Array(colour),depth:new Float32Array(below),index:new Uint32Array(index),
  hairs:chosen,skipped:hairs.length-chosen.length}
}

/** Unit direction of a line of points at point i.
 * @param {number[][]} points - points in order [mm]
 * @param {number} i - number of the point [none]
 * @returns {number[]} unit vector [none]
 * @equation central difference
 * @source none, geometry
 * @limits at both ends the one-sided difference is used
 */
function tangentAt(points,i){
 const a=points[max(0,i-1)],b=points[min(points.length-1,i+1)] // not a limit: both ends have one neighbour only
 const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],size=hypot(...d)||1 // not a limit: two equal points have no direction
 return d.map(x=>x/size)
}

/** Read a root curve in any of the forms used here and space its points evenly, denser at the bulb.
 * @param {object|number[]} path - points as [[x,y,z],...], a flat array, or {points} [mm]
 * @param {number} count - number of points wanted [none]
 * @returns {object} {points, arc}: points and their distance from the opening [mm]
 * @equation linear along the arc; sample s = L (1 - (1-t)^1.35)
 * @source none, geometry
 * @limits straight between the given points
 */
export function resample(path,count){
 const raw=path.points??path,source=[] // not a limit: both forms of the curve are accepted
 if(typeof raw[0]==='number')for(let i=0;i<raw.length;i+=3)source.push([raw[i],raw[i+1],raw[i+2]])
 else for(const p of raw)source.push([p[0],p[1],p[2]])
 const sum=[0]
 for(let i=1;i<source.length;i++)sum.push(sum[i-1]+hypot(source[i][0]-source[i-1][0],source[i][1]-source[i-1][1],source[i][2]-source[i-1][2]))
 const total=sum[sum.length-1],points=[],arc=new Float64Array(count)
 for(let i=0,k=0;i<count;i++){
  const s=total*(1-(1-i/(count-1))**1.35)
  while(k<source.length-2&&sum[k+1]<s)k++
  const t=min(1,max(0,(s-sum[k])/max(1e-9,sum[k+1]-sum[k]))) // not a limit: guards the last digit and points that coincide
  arc[i]=s;points.push(source[k].map((x,a)=>x+(source[k+1][a]-x)*t))
 }
 return {points,arc}
}

/** Makes the points and triangles of a small ball that every gland lobe shares.
 * @returns {object} {points: unit vectors [none], faces: point numbers [index]}
 * @equation sphere in angles, 8 by 6 fields
 * @source none, geometry
 * @limits see limits: gland-shape
 */
function makeBall(){
 // A ball of 8 by 6 fields, shared by every lobe.
 const points=[],faces=[],w=9
 for(let j=0;j<=6;j++)for(let i=0;i<=8;i++){
  const a=PI*j/6,b=2*PI*i/8;points.push([sin(a)*cos(b),sin(a)*sin(b),cos(a)])
  if(i&&j){const k=j*w+i;faces.push(k-w-1,k-1,k,k-w-1,k,k-w)}
 }
 return {points,faces}
}
/** The shared ball.
 * @type {object} see makeBall [none]
 * @equation none, bookkeeping
 * @source none
 * @limits see limits: gland-shape
 */
const ball=makeBall()

/** Add the oil gland of one root: round lobes on the side where the free hair leans.
 * @param {function} put - adds one point [none]
 * @param {number[]} index - triangle list to extend [none]
 * @param {number[]} middle - point of the root at a third of its length [mm]
 * @param {number[]} lean - unit side direction [none]
 * @param {number[]} up - outward skin normal [none]
 * @param {number} seed - seed of the draw [none]
 * @param {number} k - hair number [none]
 * @returns {number} number of lobes [none]
 * @equation lobe centres spread over about 120 degrees round the root
 * @source 03-follicle G09, G16, G29, G30: at a third of the length, lean side, lobes 0.13 to 0.39 mm
 * @limits see limits: gland-shape
 */
function glandLobes(put,index,middle,lean,up,seed,k){
 const other=[up[1]*lean[2]-up[2]*lean[1],up[2]*lean[0]-up[0]*lean[2],up[0]*lean[1]-up[1]*lean[0]],lobes=6
 for(let l=0;l<lobes;l++){
/** Draws one repeatable random number for this lobe.
 * @param {number} salt - number that keeps the draws apart [none]
 * @returns {number} 0 to 1 [none]
 * @equation none, see uniform in lab/cycles.js
 * @source lab/cycles.js
 * @limits none
 */
  const draw=salt=>uniform(seed,k*8+l,salt)
  const r=(.17+.22*draw(0x51a7))/2,angle=(l/(lobes-1)-.5)*2.1+.3*(draw(0x77b1)-.5),far=.1+r*.75+.04*draw(0x3391),down=.24*(draw(0x9c2d)-.95)
  const c=middle.map((x,a)=>x+far*(cos(angle)*lean[a]+sin(angle)*other[a])-down*up[a])
  let first=-1
  for(const p of ball.points){
   const n=lean.map((x,a)=>p[0]*x+p[1]*other[a]+p[2]*up[a])
   const at=put(c.map((x,a)=>x+n[a]*r*(p[2]?1.12:1)),n,n.map(x=>x*r),up,0,0,0,1)
   if(first<0)first=at
  }
  for(const f of ball.faces)index.push(first+f)
 }
 return lobes
}

/** Add the small muscle that runs from one root up to the outer skin.
 * @param {function} put - adds one point [none]
 * @param {number[]} index - triangle list to extend [none]
 * @param {number[]} foot - point of the root at 0.4 of its length [mm]
 * @param {number[]} pore - opening of the root [mm]
 * @param {number[]} lean - unit side direction [none]
 * @param {number[]} up - outward skin normal [none]
 * @param {(function|null)} room - room(way) gives how far the muscle can go in this direction before the piece ends, null when it ends nowhere [mm]
 * @returns {number} length of the muscle, up to the cut when it is cut off [mm]
 * @equation length = (depth of the foot - 0.13) / sin 30
 * @source 03-follicle G08, G12, P06, P32: 0.25 mm wide, 30 degrees to the skin, at 0.4 of the length, inside the bend
 * @limits see limits: muscle-shape
 */
function muscleBand(put,index,foot,pore,lean,up,room=null){
 const depth=(pore[0]-foot[0])*up[0]+(pore[1]-foot[1])*up[1]+(pore[2]-foot[2])*up[2],whole=max(.3,(depth-.13)/sin(PI/6))
 const along=lean.map((x,a)=>x*cos(PI/6)+up[a]*sin(PI/6)),wide=[up[1]*lean[2]-up[2]*lean[1],up[2]*lean[0]-up[0]*lean[2],up[0]*lean[1]-up[1]*lean[0]]
 const thick=[along[1]*wide[2]-along[2]*wide[1],along[2]*wide[0]-along[0]*wide[2],along[0]*wide[1]-along[1]*wide[0]],rings=14,sides=10
 const length=min(whole,room?room(along):whole) // where the knife went through, see block-roots
 if(length<=.12)return 0 // not a limit: it starts 0.12 mm beside the middle of the root, so nothing of it is inside the piece
 for(let i=0;i<=rings;i++){
  const t=i/rings*(length-.12)/(whole-.12),sag=-.10*sin(PI*t),taper=.35+.65*sin(PI*min(1,.12+.88*t))**.6
  const c=foot.map((x,a)=>x+(.12+t*(whole-.12))*along[a]+sag*thick[a])
  for(let j=0;j<=sides;j++){
   const angle=2*PI*j/sides,o=wide.map((x,a)=>.125*taper*cos(angle)*x+.06*taper*sin(angle)*thick[a]),n=wide.map((x,a)=>cos(angle)/.125*x+sin(angle)/.06*thick[a]),size=hypot(...n)
   const at=put(c.map((x,a)=>x+o[a]),n.map(x=>x/size),o,along,t*whole,length-t*whole,0,2)
   if(i&&j){const w=sides+1;index.push(at-w-1,at,at-1,at-w-1,at-w,at)}
  }
 }
 return length
}

/** Map of all hair openings: which hair group is nearest to a place, and the exact place and direction of every hair.
 * @param {object} options - what to map [none]
 * @param {object[]} options.sets - root records of each section [mm, rad]
 * @param {number[]} [options.bounds=[-1.34,-1.12,1.34,2.2]] - area of the map: u and v of both corners [rad]
 * @param {number} [options.texel=.25] - size of one cell [mm]
 * @param {number} [options.reach=1.1] - how far a hair group is seen [mm]
 * @returns {object} {index, width, height, bounds, hairs, hairsWidth, hairsHeight, order, groups, crowded}: index holds first hair (24 bit) and count (8 bit) per cell; hairs holds two times four numbers per hair: opening xyz + free radius, exit xyz + state + width [mm]
 * @equation nearest group by surface distance; free radius = shortest distance from a group to its border with another group
 * @source openings and directions: root records (03, 04)
 * @limits see limits: pore-reach, pore-grid, pore-count
 */
export function poreMap({sets,bounds=[-1.34,-1.12,1.34,2.2],texel=.25,reach=1.1}){
 const [u0,v0,u1,v1]=bounds,step=texel/92,width=max(2,ceil((u1-u0)/step)),height=max(2,ceil((v1-v0)/step)),du=(u1-u0)/width,dv=(v1-v0)/height
 let total=0
 for(const set of sets)total+=set.count
 const order=new Uint32Array(total),ownerSet=new Uint16Array(total),hairsWidth=1024,hairsHeight=max(1,ceil(2*total/hairsWidth))
 const hairs=new Float32Array(4*hairsWidth*hairsHeight),index=new Uint8Array(4*width*height)
 const near=new Float32Array(width*height).fill(Infinity),group=new Int32Array(width*height).fill(-1)
 const starts=[],counts=[],place=[]
 let slot=0,crowded=0
 for(let s=0;s<sets.length;s++){
  const set=sets[s],members=new Map(),slots=new Uint32Array(set.count)
  for(let k=0;k<set.count;k++){const id=set.unit?set.unit[k]:k,list=members.get(id);if(list)list.push(k);else members.set(id,[k])}
  for(const list of members.values()){
   const g=starts.length;starts.push(slot);counts.push(min(8,list.length));crowded+=max(0,list.length-8)
   for(const k of list){
    const x=set.position[3*k],y=set.position[3*k+1],z=set.position[3*k+2],at=8*slot
    order[slot]=k;ownerSet[slot]=s;slots[k]=slot
    hairs[at]=x;hairs[at+1]=y;hairs[at+2]=z
    hairs[at+4]=set.exit[3*k];hairs[at+5]=set.exit[3*k+1];hairs[at+6]=set.exit[3*k+2]
    hairs[at+7]=((set.wide?.[k]??98)+(set.thin?.[k]??58))/2000+hairCode(set.phase?.[k])
    // Paint this hair into the cells around it, keeping the nearest group.
    const u=set.u[k],v=set.v[k],r=hypot(x,y-8,z-53),su=r*du,sv=max(.02,r*cos(u)*dv),ru=ceil(reach/su),rv=ceil(reach/sv),cu=(u-u0)/du-.5,cv=(v-v0)/dv-.5
    for(let j=max(0,ceil(cv-rv));j<=min(height-1,floor(cv+rv));j++)for(let i=max(0,ceil(cu-ru));i<=min(width-1,floor(cu+ru));i++){
     const d=((i-cu)*su)**2+((j-cv)*sv)**2,cell=j*width+i
     if(d<reach*reach&&d<near[cell]){near[cell]=d;group[cell]=g}
    }
    slot++
   }
  }
  place.push(slots)
 }
 const free=new Float32Array(starts.length).fill(reach)
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const cell=j*width+i,g=group[cell]
  if(g<0)continue
  for(const other of [i+1<width?cell+1:-1,j+1<height?cell+width:-1]){
   const h=other<0?-1:group[other]
   if(h<0||h===g)continue
   const a=sqrt(near[cell]),b=sqrt(near[other])
   if(a<free[g])free[g]=a
   if(b<free[h])free[h]=b
  }
  const start=starts[g];index[4*cell]=start&255;index[4*cell+1]=start>>8&255;index[4*cell+2]=start>>16&255;index[4*cell+3]=counts[g]
 }
 for(let g=0;g<starts.length;g++){
  const end=g+1<starts.length?starts[g+1]:slot
  for(let k=starts[g];k<end;k++)hairs[8*k+3]=free[g]
 }
 return {index,width,height,bounds:[u0,v0,du,dv],hairs,hairsWidth,hairsHeight,order,ownerSet,place,groups:starts.length,count:total,crowded}
}

/** Whole number that tells the shader what stands in an opening.
 * @param {number} phase - growth phase of the record: 0 growing, 1 shrinking, 2 resting, 3 ready to fall, 4 no hair in this opening now [none]
 * @returns {number} 0 growing, 1 resting, 2 empty [none]
 * @equation none, bookkeeping
 * @source INTERFACE.md hairState: 0 growing, 1 resting, 2 empty pore, 3 snapped, 4 cut
 * @limits shrinking hairs are drawn like growing ones
 */
export const hairCode=phase=>phase===4?2:phase>=2?1:0

/** Change what stands in some openings, for example after a hair was pulled out.
 * @param {object} map - result of poreMap [none]
 * @param {number} set - number of the section in `sets` [none]
 * @param {Uint8Array} state - one state per hair: 0 growing, 1 resting, 2 empty pore, 3 snapped, 4 cut [none]
 * @returns {number} how many openings changed [none]
 * @equation none, bookkeeping
 * @source INTERFACE.md hairState
 * @limits the caller must upload the hair table again
 */
export function setHairStates(map,set,state){
 const slots=map.place[set]
 let changed=0
 for(let k=0;k<slots.length;k++){
  const at=8*slots[k]+7,old=map.hairs[at],width=old-floor(old)
  if(floor(old)!==state[k]){map.hairs[at]=state[k]+width;changed++}
 }
 return changed
}

/** Distances to the two nearest random points on a repeating square, for every pixel.
 * @param {number} size - pixels per side [px]
 * @param {number} count - cells per side [none]
 * @param {number} seed - seed of the draw [none]
 * @param {number[]} bend - strength in cells, then four whole numbers: waves that bend straight lines [none]
 * @param {number} loose - how far a point may lie from the middle of its cell, 0 even to 0.84 random [none]
 * @returns {object} {first, second, cell}: distances in cells and the cell number [none]
 * @equation Worley noise, one point per cell; sin(a+b) from tables of sin and cos
 * @source assumption, a pattern generator only
 * @limits see limits: cells-near
 */
function cells(size,count,seed,bend=[0,1,1,1,1],loose=.84){
 const first=new Float32Array(size*size),second=new Float32Array(size*size),cell=new Uint16Array(size*size)
 const px=new Float32Array(count*count),py=new Float32Array(count*count),s=new Float32Array(size),c=new Float32Array(size)
 for(let k=0;k<px.length;k++){px[k]=.5+loose*(uniform(seed,k,0x1f35)-.5);py[k]=.5+loose*(uniform(seed,k,0x9ad1)-.5)}
 for(let k=0;k<size;k++){s[k]=sin(2*PI*k/size);c[k]=cos(2*PI*k/size)}
 const [amount,a1,b1,a2,b2]=bend,scale=count/size,wrap=new Int32Array(count+2)
 for(let k=0;k<count+2;k++)wrap[k]=(k+count-1)%count
 for(let y=0,k=0;y<size;y++){
  const p=b1*y%size,q=b2*y%size
  for(let x=0;x<size;x++,k++){
   const m=a1*x%size,n=a2*x%size
   let X=(x+.5)*scale+amount*(s[m]*c[p]+c[m]*s[p]),Y=(y+.5)*scale+amount*(s[n]*c[q]-c[n]*s[q])
   if(X<0)X+=count;else if(X>=count)X-=count
   if(Y<0)Y+=count;else if(Y>=count)Y-=count
   const i=X|0,j=Y|0,fx=X-i,fy=Y-j
   let one=9,two=9,own=0
   for(let b=0;b<3;b++){
    const row=wrap[j+b]*count
    for(let a=0;a<3;a++){
     const at=row+wrap[i+a],dx=a-1+px[at]-fx,dy=b-1+py[at]-fy,d=dx*dx+dy*dy
     if(d<one){two=one;one=d;own=at}else if(d<two)two=d
    }
   }
   first[k]=sqrt(one);second[k]=sqrt(two);cell[k]=own
  }
 }
 return {first,second,cell}
}

/** Repeating pattern of fine skin lines and bumps, stored as slopes.
 * @param {number} size - pixels per side [px]
 * @param {number} period - side of the square [mm]
 * @param {number} seed - seed of the draw [none]
 * @returns {object} {data, size, period, slopeRange, variance}: four bytes per pixel = slope x, slope y, squared slope, height; variance is the mean squared slope outside the furrow walls [none, mm]
 * @equation height = domes (1 - 1.6 d^2) and -depth exp(-(e/w)^2) along cell borders, on three sizes, + bumps; slope by central difference
 * @source heights and the two larger sizes: assumption, by eye after close photos of shaved scalp; finest spacing 0.24 mm and bumps of 42 um: 08 R01 to R05 (cheeks)
 * @limits see limits: relief-from-cheek, relief-repeat, relief-walls, relief-stored
 */
export function reliefTile(size=1024,period=12,seed=11){
 const height=new Float32Array(size*size),pixel=period/size
 for(const [across,depth,wide,salt,bend,dome,line] of [[1.05,.045,1,5,[.40,1,4,6,2],1,0],[.60,.013,.036,3,[.36,2,5,8,3],.25,.8],[.24,.009,.024,7,[.48,3,7,9,4],.30,.8]]){
  const count=round(period/across),{first,second,cell}=cells(size,count,seed+salt,bend),mm=period/count,strength=new Float32Array(count*count)
  for(let k=0;k<strength.length;k++)strength[k]=.5+uniform(seed,k,salt)
  for(let k=0;k<height.length;k++){
   const edge=.5*(second[k]-first[k])*mm/wide
   height[k]+=depth*(dome*strength[cell[k]]*(1-min(1,1.6*first[k]*first[k]))-(line&&edge<3?line*strength[cell[k]]*exp(-edge*edge):0))
  }
 }
 // Fine bumps: smooth random heights on two lattices, 42 and 95 um apart.
 for(const [apart,high,salt] of [[.042,.0050,0x4b1d],[.095,.0070,0x2f61]]){
  const n=round(period/apart),lattice=new Float32Array(n*n)
  for(let k=0;k<lattice.length;k++)lattice[k]=high*(uniform(seed,k,salt)-.5)
  for(let y=0,k=0;y<size;y++){
   const Y=(y+.5)*n/size,j=floor(Y),t=Y-j,b=t*t*(3-2*t),j0=(j%n)*n,j1=((j+1)%n)*n
   for(let x=0;x<size;x++,k++){
    const X=(x+.5)*n/size,i=X|0,s=X-i,a=s*s*(3-2*s),i1=(i+1)%n
    height[k]+=(lattice[j0+i]*(1-a)+lattice[j0+i1]*a)*(1-b)+(lattice[j1+i]*(1-a)+lattice[j1+i1]*a)*b
   }
  }
 }
 let low=Infinity,high=-Infinity,variance=0
 for(let k=0;k<height.length;k++){const h=height[k];if(h<low)low=h;if(h>high)high=h}
 const data=new Uint8ClampedArray(4*size*size),slopeRange=.8,wall=.16
 for(let y=0,k=0;y<size;y++){
  const up=((y+1)%size)*size,down=((y+size-1)%size)*size
  for(let x=0;x<size;x++,k++){
   const sx=(height[y*size+(x+1)%size]-height[y*size+(x+size-1)%size])/(2*pixel),sy=(height[up+x]-height[down+x])/(2*pixel),power=min(wall,sx*sx+sy*sy)
   variance+=power
   data[4*k]=127.5+127.5*sx/slopeRange;data[4*k+1]=127.5+127.5*sy/slopeRange;data[4*k+2]=255*power/wall;data[4*k+3]=255*(height[k]-low)/(high-low)
  }
 }
 return {data:new Uint8Array(data.buffer),size,period,slopeRange,wall,variance:variance/height.length,heightRange:high-low}
}

/** Repeating pattern of the pigment net and the white dots, seen only under a magnifier.
 * @param {number} size - pixels per side [px]
 * @param {number} period - side of the square [mm]
 * @param {number} seed - seed of the draw [none]
 * @returns {object} {data, size, period, meanTone, dots}: four bytes per pixel = net tone (0 line, 1 pale cell), white dot, slow patches, flake shape [none]
 * @equation cells 0.11 mm apart, each with its own dark ring 14 um thick; dots by best-candidate sampling
 * @source 08 M01 to M03 spacing, M09 ring, T30 195 dots per cm2, T26 dot width 0.25 mm, M06 three soft rings
 * @limits see limits: net-shape, relief-repeat
 */
export function pigmentTile(size=1024,period=9,seed=23){
 const turn=2*PI,count=round(period/.112),pixel=period/size,mm=period/count,net=cells(size,count,seed,[.6,1,4,5,2],.5)
 const radius=new Float32Array(count*count),mark=new Uint8Array(count*count)
/** Smooth step from 0 to 1.
 * @param {number} a - start [mm]
 * @param {number} b - end [mm]
 * @param {number} x - place [mm]
 * @returns {number} share, 0 to 1 [none]
 * @equation t t (3 - 2 t)
 * @source none, geometry
 * @limits see limits: tile-tones
 */
 const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
 for(let k=0;k<radius.length;k++){radius[k]=mm*(.42+.16*uniform(seed,k,0x91c));mark[k]=255*uniform(seed,k,0x3aa7)}
 // White dots: each new dot takes the most open place of 14 tries, so they keep apart.
 const wanted=round(195*(period/10)**2),dots=[]
 for(let k=0;k<wanted;k++){
  let best=null,open=-1
  for(let l=0;l<14;l++){
   const x=period*uniform(seed,k*14+l,0x7e11),y=period*uniform(seed,k*14+l,0x2c53)
   let gap=1e9
   for(const p of dots){const a=abs(p[0]-x),b=abs(p[1]-y);gap=min(gap,hypot(min(a,period-a),min(b,period-b)))}
   if(gap>open){open=gap;best=[x,y,.105+.035*uniform(seed,k,0x66d)]}
  }
  dots.push(best)
 }
 const white=new Float32Array(size*size)
 for(const [x,y,r] of dots){
  const reach=ceil(1.6*r/pixel),cx=round(x/pixel),cy=round(y/pixel)
  for(let b=-reach;b<=reach;b++)for(let a=-reach;a<=reach;a++){
   const d=hypot(a,b)*pixel/r,rings=.84+.16*cos(9*d),value=(1-smooth(.72,1.35,d))*rings,k=((cy+b+size)%size)*size+(cx+a+size)%size
   if(value>white[k])white[k]=value
  }
 }
 const data=new Uint8ClampedArray(4*size*size),wave=new Float32Array(size)
 for(let k=0;k<size;k++)wave[k]=sin(turn*k/size)
 let sum=0
 for(let y=0,k=0;y<size;y++)for(let x=0;x<size;x++,k++){
  const own=net.cell[k],r=radius[own],d=net.first[k]*mm,edge=.5*(net.second[k]-net.first[k])*mm
  // Pale round cells packed side by side. A cell ends at its own circle or, where
  // a neighbour is close, at a thin brown line halfway between the two.
  const h=min(1,max(0,.5+(r-d-edge)/.024)),inside=r-d+(edge-r+d)*h-.012*h*(1-h)
  const pale=smooth(-.002,.021,inside),ring=exp(-(((inside+.001)/.008)**2))*(1-.6*h)
  const tone=min(1,max(0,.52+.46*pale-.34*ring))
  sum+=tone
  const patch=.5+.2*wave[(x+2*y+163)%size]+.17*wave[(3*x+size-y+342)%size]+.13*wave[(2*x+5*y+65)%size]
  data[4*k]=255*tone;data[4*k+1]=255*white[k];data[4*k+2]=255*patch;data[4*k+3]=mark[own]
 }
 return {data:new Uint8Array(data.buffer),size,period,meanTone:sum/(size*size),dots:dots.length}
}
