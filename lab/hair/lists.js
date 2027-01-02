// The lists of a loc: what is kept about the loc as a whole, each of its holes, pieces, fallen hairs, loose ends and tangles.
//
// They lie in the memory of the fast program (days.c) in exactly this order. loc.js works with them, regroup.js makes one loc out of others.

/** Hair in one piece, for a hair of average speed [mm]. */
export const piece=2
export const settings=['day','size','from','fallen','lost','lostMm','cutMm','farthest','g0','night','own','wide','rest','newHair','wind','windShare','loops','loss','tail','stir','squash','pack','packLoose','packCoil','packLocked','packHold','stiffen','shrink','untwist','drawIn','endFree','half','seed','loc','broad','long','reachTips','reachRoots','reachHooks','scalesWith','scalesAgainst','friction','wetter','skin','since','knots','twistHolds','hookHolds','drag','dragAt','dragPower']
/** More of the same list, behind the ways of twisting: what has happened so far, and the numbers of wear (wear.js). `slid`, `broke`, `tension` and what begins with `open` are kept by loc.js alone. `gathered` = place down to which a hand last laid the hair, -Infinity when none ever did. `pulled` = days since the last look at what hands and collars pull with, each as often as hands were in the hair against the usual. `drawnIn` = place of the end of the loc when a hook closed it, -Infinity when nobody did: what reached further out was drawn in. */
export const more=Object.freeze(Object.fromEntries(['halves','combed','wornOff','torn','tears','slid','broke','outer','wearOff','wearIn','bare','lints','lintOut','catches','catchAt','holdsWith','breaksAt','together','pulls','hangs','hangAt','load','slideWet','softer','awake','oils','films','filmAt','gels','gelLasts','flattens','flatAt','rinses','sticks','curlDrag','damp','dampSince','one','grease','greaseAt','oiled','flakes','tension','tensionAt','oilStays','openAt','openSlid','openBroke','openLeft','tearAt','gathered','pulled','curly','curlLeast','curlTouch','curlHooks','curlLasts','kneads','drawnIn','thins','newton','soaks'].map((name,i)=>[name,75+i])))
/** `madeAt` = hair that the hair of day 0 had made by then [mm]; `ageing` = share of its growing time that each mm of the present hair takes [1/mm], 0 for hair from outside. `lostHairs` = hairs of this hole that came out of the loc or were cut off whole. `elsewhere` = hair of this hole that lies in other locs since the head was parted anew [mm]. `straight` = what a hair lacks of the coil that the hair of this head has by nature: 0 for its own hair, 1 for hair from outside that never had one. */
export const holes=['run','area','first','born','stops','falls','next','speed','generation','out','full','bornAt','stopAt','gone','cutOff','cutAt','natural','breaks','named','across','along','stretchX','stretchY','moved','runNext','lostHairs','elsewhere','madeAt','ageing','straight']
/** `curled` = how much of its coil the hair still has after heat and relaxers; `plain` = volume of the hair that never had one [mm3]. */
export const pieces=['hairs','hair','volume','holds','order','packing','contour','added','steady','opens','ownCoil','style','turned','luck','closed','tangled','hooked','hookSum','hookMade','worn','wornIn','sound','soundIn','lint','frayed','frays','later','laterWet','laterGain','rough','oil','gel','residue','curled','flat','gap','dark','mould','hung','joins','tint','plain']
/** How the strands of a piece run, `style` of a piece: 0 = as the loc was started, or as the person twists it by habit; 1 and up = number in `retwists` of loc.js + 1; `looks` and up = number in `starts` + `looks`. */
export const looks=10
export const fallen=['k','gen','tip','root','speed','born','old','part','age','broken','ageing']
/** Of every hair, for its tip and then for its root end: how far it is on the way to its next winding, windings it has made. Hairs are numbered: first the one that stands in each hole, then the fallen ones. */
export const ends=4
/** Words of one tangle in the list: hair that made it with its kind, neighbour and knot; hair it holds on to; how much it still stands; place; age of the head when it came. */
export const words=5,kinds=['tip','root','hook']
/** Numbers of the list `settings` that the fast program has room for. The last twenty of them, from `pathsAt` on, say for every `style` how much hair its strands take at least. */
export const pathsAt=200,settingRoom=220

/** Hair that lies in a loc although no hole of its section made it: hair from outside (its `who` counts from `outside` on), or what was left in this loc of holes that belong to other locs since the head was parted anew. Each row is like a hole that never grows a hair. They come in the lists behind the holes of the section.
 * who = number of the hole, x, y = where it lies on the plan of the section [mm], wide, thin = its hair [um], mm = hair that it brought along [mm], from = number of the hole on the head in which that hair grew, -1 for hair that somebody bought */
export const noGuests=Object.freeze({count:0,who:new Float64Array(0),x:new Float64Array(0),y:new Float64Array(0),wide:new Float32Array(0),thin:new Float32Array(0),mm:new Float64Array(0),from:new Float64Array(0)})
/** First number for hair from outside. No head has so many holes. */
export const outside=1e9
export const isOutside=who=>who>=outside
/** Two lists one behind the other, as the kind of the first one or as `Kind`. */
export const behind=(a,b,Kind=a.constructor)=>{const out=new Kind(a.length+b.length);out.set(a);out.set(b,a.length);return out}
