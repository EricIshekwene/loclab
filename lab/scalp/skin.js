// The scalp skin as one elastic sheet that lies on springs over the skull.
// Skin, fat and galea move together, so one sheet stands for all three. It
// stretches and wrinkles (law L1), shears through its thickness (L2), and is
// held up, down and sideways by the tissue below (L3 to L5). Hairs, the small
// rigid necks of locs, a hand, a finger tip and the sliding scalp (cap.js) all
// act on it. Everything is one energy, so what pulls on one side holds on the
// other. A time law makes the skin ease and settle (L7).
//
// Units: mm, N, s, rad. The numbers describe movement and force. They say
// nothing about what is good or bad for a person.
import {Turn,coiled,woundLength,woundPull,woundStiffness} from './turn.js'
const {abs,acos,asin,atan2,cos,exp,expm1,max,min,round,sin,sqrt,PI}=Math

/** Every simplification, every cap and every number held back in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'skin-one-sheet',where:'skinLaws, SkinSheet',what:'Skin, fat and galea are one sheet on springs.',
  why:'They move together, and one sheet is fast enough to solve 60 times a second.',effect:'No layer slides on its own except the whole sheet on the galea and the scalp on the skull. Movement deep in the fat is not shown.',evidence:'assumption'},
 {id:'skin-lift-law',where:'skinLaws',what:'How much stiffer skin gets when it is lifted high (liftLock) was never measured. The same number is used for sideways.',
  why:'Published lifts end at about 2 mm.',effect:'Tents under more than about 1 N are a guess within the range of liftLock (1 to 12).',evidence:'assumption'},
 {id:'skin-press-data',where:'skinLaws, press, floorForces, floorStiffness',what:'The pressing law is fitted to dents up to 0.4 of the thickness and has no dents below 0.1 of it on the stiff spring.',
  why:'The study pressed until it became unpleasant, not further.',effect:'Deeper dents run on along the same curve.',evidence:'derived'},
 {id:'skin-tip-factor',where:'tipFactor, floorForces, floorStiffness, energy, forces',what:'The springs under a tip are scaled by its width. Without a tip the factor is 1. A width that is not given is twice the radius.',
  why:'A bed of springs grows too fast with the width of the tip.',effect:'Fitted for 3 to 16 mm and used outside that range too. The scale acts on the whole window while a tip is there.',evidence:'derived'},
 {id:'skin-no-bending',where:'skinLaws, stretchForces, energy',what:'The sheet has no stiffness against bending. Squeezed skin folds without force, and slack skin has none at all.',
  why:'Known rule for thin sheets (tension field).',effect:'Folds are not drawn one by one, only their mean surface.',evidence:'derived'},
 {id:'skin-mesh',where:'makeWindow, gradedLines, shift',what:'Skin points are 1.4 mm apart in the middle 28 mm and up to about 9 mm at the edge. Between them the skin is straight.',
  why:'1521 points are enough for the tent of a loc.',effect:'Against the other solver: under 2 % in the middle, up to 13 % too much at 15 to 20 mm from the middle, where the lift is under a tenth. A 5 mm spot needs cells of 0.25 mm.',evidence:'derived'},
 {id:'skin-rim',where:'makeWindow, linearize',what:'The outer edge of the window does not move against the galea.',
  why:'Skin that is 55 mm away hardly feels the loc.',effect:'Pulls close to the edge of a window are held too firmly. The window should be centred on the load.',evidence:'derived'},
 {id:'skin-map-edge',where:'hold, turnedChart, point, makeWindow, setTies',what:'Places are kept 1e-9 inside the map of the head. On a map that is smaller than the head, as in tests, skin past its edge goes on at the height of the edge, and hair roots outside it are moved to the edge.',
  why:'The last line of a map has no neighbour.',effect:'None in the simulator, whose map is the whole head, see region-beyond-map in regions.js. makeWindow counts such points in `beyond`, setTies counts moved roots in tiesMoved.',evidence:'derived'},
 {id:'skin-springs',where:'floorForces, SkinSheet',what:'The tissue below acts on the skin points, in the directions of the resting skin.',
  why:'Simple, and exact for small tilts.',effect:'At steep tents the springs do not turn along.',evidence:'derived'},
 {id:'skin-frame',where:'SkinSheet, evaluate, forces',what:'When the scalp glides, the skin moves along but is not turned with it.',
  why:'The turn is under 0.12 rad.',effect:'Forces stay in balance. Moments are off by up to 2.3 % of load x head radius (printed in skin.test.mjs), and more when the skin at rest is stretched more.',evidence:'derived'},
 {id:'skin-rest-force',where:'SkinSheet',what:'The tension of resting skin is balanced by a constant force of the tissue below, and it does not ease.',
  why:'Without it the resting head would shrink.',effect:'The pull of skin tension on the skull is not shown.',evidence:'assumption'},
 {id:'skin-easing',where:'relaxation, relaxedShare, solve, beginStep',what:'0.48 of the force of a stretch eases within seconds (4 s), and the shape in which the skin rests creeps after 0.47 of a movement within minutes (270 s). The same in all layers and at every stretch, and all of it comes back.',
  why:'Three groups of living people were measured, and this law of four numbers meets five of the six results. A light press on the forehead comes back 79 % in 6 s (80 % at age 20, 65 % at 70). A scalp wound held closed for 5 and 30 minutes closes with 0.53 and 0.38 of the first force (0.56 and 0.35), and its gap is 0.28 and 0.42 smaller (0.30 and 0.42). Forehead skin under suction grows by 11 % in 10 s (10 %).',
  effect:'The sixth result is missed: after suction the skin of the model goes back by 48 % of its lift within 3 s, foreheads by 38 %. Nothing was measured on scalp in the first 300 s, and nothing at strong pulls after release. The wound study reads its loss as skin that stays longer; here it comes back within about 20 minutes.',evidence:'assumption'},
 {id:'skin-easing-flat',where:'stretchForces, floorForces, evaluate',what:'The movement to which the resting shape has crept is taken off as a plain difference of places, not as a new shape with its own slopes.',
  why:'It keeps the balance of forces exact and every step solvable.',effect:'After minutes under a pull the skin pulls back at a lower slope than the tent really has. Moments of such skin are off by the crept way times the force in the skin.',evidence:'assumption'},
 {id:'skin-no-mass',where:'solve',what:'Skin has no weight and no inertia. A step of zero or endless time leaves those of the cap out as well.',
  why:'The skin of a window weighs about 70 g and settles in milliseconds.',effect:'No ripples run through the skin.',evidence:'derived'},
 {id:'skin-balance',where:'allowed, solve',what:'Balance counts as found when the sizes of all left-over forces add up to under 1e-4 of the load plus 1e-6 N.',
  why:'No solver reaches zero.',effect:'The missing force is always smaller than this sum. Both numbers are in the report.',evidence:'derived'},
 {id:'skin-rounds',where:'solve, linearSolve, lineSearch, settleTip, constructor',what:'At most 100 Newton steps, 600 inner steps each, 40 trial lengths of 0.1 to 0.9 of the open piece, 12 rounds of loosened grip and 30 updates of friction.',
  why:'A loop needs an end.',effect:'If one is reached, converged is false, reason says which, and time does not move on. A finger that jumps by more than about 0.3 mm in one step can reach it: use smaller steps.',evidence:'derived'},
 {id:'skin-solver-help',where:'find, prepare, linearize, bodyStiffness, tieStiffnessInto, tipStiffness, advance, lowestValue, lineSearch, linearSolve, foresee, factor, lump',what:'Helpers of the solver: a raised diagonal, a spring that holds a neck on slack hairs, left-out negative and one-sided parts of the stiffness, tiny numbers instead of zero, angles and a first guess kept in range.',
  why:'They keep every step downhill.',effect:'They change the number of steps, never the balance that is reached.',evidence:'derived'},
 {id:'skin-go-back',where:'solve, goBack',what:'When a solve fails and ends with more force left over than at its start, the last shape in balance comes back.',
  why:'Some loads have no balance, for example a neck that is pushed off its hairs.',effect:'The report still says that it failed, with the force that was left over.',evidence:'derived'},
 {id:'skin-overflow',where:'stretchForces, evaluate, lineSearch',what:'A trial step that would overflow the exponential law is cut to a quarter.',
  why:'The law grows without end.',effect:'The law itself is never cut.',evidence:'derived'},
 {id:'skin-friction-fit',where:'solve, regrip, gripGap',what:'Friction is worked out with a push that may differ from the final push by up to 1 % of it.',
  why:'Friction depends on the push and has no energy of its own.',effect:'The side force of a sliding finger is right within 1 %. gripGap in the report says how close it is.',evidence:'derived'},
 {id:'skin-friction-two',where:'settleTip, drag, tipForces, endStep',what:'A skin point that starts to slide keeps sliding until the end of the step.',
  why:'Start friction and moving friction are two numbers.',effect:'Sticking again is seen one step late.',evidence:'derived'},
 {id:'skin-pad',where:'tipForces, drag',what:'The skin sinks into a tip by the squash of its pad, and grips by a sideways spring of 2/3 of the pad.',
  why:'The caller gives one stiffness per area.',effect:'Even a hard tip lets the skin in by a few hundredths of a millimetre. tipSquashMm in the report says how much.',evidence:'derived'},
 {id:'skin-tip-cover',where:'coverSkin',what:'Which skin points lie under the tip is decided once per step, with a soft border of a third of a cell.',
  why:'Points would flip in and out otherwise.',effect:'Dent forces are within about 6 % for tips of 10 mm and more, up to 8 % at 2 mm depth. A 3 mm tip needs cells of 0.35 mm; on 1.4 mm cells it can be 25 % off.',evidence:'derived'},
 {id:'skin-tip-shape',where:'tipForces, coverSkin',what:'A tip is a round rod that stands on the skin. One tip at a time. No radius of the edge given means a sharp edge.',
  why:'Enough for a finger, a comb tooth and a retwist tool.',effect:'A tool that lies flat on the skin is wrong.',evidence:'assumption'},
 {id:'skin-leash',where:'bodyForces, bodyStiffness',what:'Above maxN the hand slips along the loc at constant pull. Without maxN it never slips. A leash with a law of its own pulls as that law says.',
  why:'The grip limit is one number.',effect:'The caller has to move the grip by leashSlipMm. With a law of its own the loc engine does that.',evidence:'assumption'},
 {id:'skin-bow',where:'bodyForces, bodyStiffness',what:'The loc beyond the neck resists a turn of the neck like one spring, the same in all directions.',
  why:'The solver knows the neck only. The loc itself moves in the loc engine.',effect:'Bending that is spread unevenly along the loc is not seen.',evidence:'derived'},
 {id:'skin-moment',where:'bear, momentOn',what:'While a neck on a spring looks for its balance, the turning load of its loc pushes on its lean and its winding (see turn.js). It is the asked moment in the pose in which it was given: at the start of the step, or at rest for the load of the resting pose.',why:'A moment with a fixed direction has no energy when its body turns, and the neck would not find its balance. What a loc really does lies on both sides: a hanging one turns its neck back, a standing one tips it further.',effect:'Within one step the moment turns along with about half of the turn of the neck: 1 % at 1 degree. At the end of a movement nothing is left of it.',evidence:'derived'},
 {id:'skin-spring',where:'sprung, springPush',what:'The spring under a neck answers to how far the loc leans and how far it is wound (see turn.js), with the stiffness that it has for small turns.',
  why:'The caller gives its stiffness for small turns. Lean and winding can be followed without a jump through every pose that a loc can reach. A turn that was written as one axis and one angle jumped at half a turn: a thick long loc got 4.4 mJ out of nothing each time and never came to rest.',effect:'Beyond a few tens of degrees the true stiffness of some hundred curled hairs is not known.',evidence:'assumption'},
 {id:'skin-wound',where:'tieForces',what:'Hairs that are wound round each other press on each other, and a part of the turning load goes from hair to hair. The skin gets that part as an even turning load on all pores of the loc, and not in this balance but from the caller.',
  why:'Where the hairs of a bundle touch is not worked out.',effect:'Which of the pores gets more and which less of the load of a wound loc is a guess. The sum is right. `pass` of the neck tells it.',evidence:'assumption'},
 {id:'skin-neck-first',where:'floating, easeNeck',what:'A single neck without a fingertip is balanced alone first, then together with the skin.',
  why:'Slack hairs turn taut one after the other. That takes many small steps, and without the skin each of them is a hundred times faster.',effect:'None on the balance: the whole system is still brought to the same left-over force.',evidence:'derived'},
 {id:'skin-bar',where:'layBars, tieForces',what:'The stiff first piece of a loc is a round bar that the skin cannot enter. It presses along the direction of the resting skin and slides on it without friction. Which skin points it can touch is chosen at the start of a step and checked at its end. When they still change after the third time, points are only added to the list, none is taken off it.',
  why:'A loc that is pulled flat lies on the scalp. Its rubbing there was never measured.',effect:'A loc that is dragged over the scalp close to its root pulls a little too hard on its hairs: by up to the friction of the loc times its push on the skin.',evidence:'assumption'},
 {id:'skin-neck-free',where:'tieForces, SkinSheet',what:'A neck without a bar is not stopped by the skin.',
  why:'One single hair has no loc that could lie on the skin.',effect:'The caller must not load such a neck into the skin. A neck with all hairs slack floats.',evidence:'assumption'},
 {id:'skin-tie-root',where:'setTies, tieForces',what:'Hair roots sit on the smooth head, the skin is made of flat triangles. A hair of no length pulls like a plain spring.',
  why:'Roots keep their published place.',effect:'Moments of a hair are off by up to 0.01 mm times its force.',evidence:'derived'},
 {id:'skin-tie-outside',where:'setTies, linkTies, tieForces, locate, loadAt',what:'A hair outside the window is tied to the rigid scalp there.',
  why:'There is no skin to move.',effect:'Counted in tiesOutside. loadAt returns false there and adds nothing.',evidence:'derived'},
 {id:'skin-squeeze-guard',where:'floorForces, energy',what:'Squares that rounding makes negative are set to zero.',
  why:'A square root needs it.',effect:'None above 1e-15.',evidence:'derived'}
]

// Constant push of a spring that has none.
const nothing=new Float64Array(6)

/** Middle of the head. The scalp slides around it and windows are drawn around it.
 * @returns {Array} [x, y, z] [mm]
 * @equation none, bookkeeping
 * @source PLAN.md, axes; the same point is used by surface() in lab/grid.js
 * @limits fits this head only
 */
export const headMiddle=[0,8,53]

/** Reach of the head map that surface(u, v) can answer.
 * @returns {object} {u:[low, high], v:[low, high]} [rad]
 * @equation none, bookkeeping
 * @source lab/grid.js, 135 x 167 points at 0.02 rad
 * @limits the outermost hair sections end 1.6 mm (side) to 4.6 mm (front) before this edge
 */
export const headReach={u:[-1.34,1.34],v:[-1.12,2.2]}

/** All directions from the middle of the head: the skin that glides over the skull goes on below the scalp with hair.
 * @returns {object} {u:[low, high], v:[low, high]} [rad]
 * @equation a quarter turn to both sides, half a turn forwards and backwards
 * @source geometry
 * @limits needs a surface that answers everywhere, such as `headPoint` in regions.js
 */
export const wholeReach={u:[-PI/2,PI/2],v:[-PI,PI]}

/** Fixed numbers inside the skin laws that are not settings.
 * bed: spring per area under a tip for a pressing stiffness of `mean`. soft: share of the thickness that dents easily.
 * widthFactor, widthPower, widthUnit: a bed of springs grows with the width squared, measured force with width^1.2, so the bed is scaled by the tip.
 * dermis: thickness of the crown's dermis that belongs to the setting skinShear. padShear: sideways over normal stiffness of a soft pad.
 * barRoom: most skin points that one bar can touch. barMargin: skin points up to this far below a bar are watched during a step. barFuzz: way over which the push of a bar grows to its full stiffness.
 * @returns {object} {bed [N/mm2], mean [N], soft [share], power [none], widthFactor [none], widthPower [none], widthUnit [mm], dermis [mm], padShear [ratio], barRoom [none], barMargin [mm], barFuzz [mm]}
 * @equation kt = widthFactor (D / widthUnit)^widthPower; padShear = 2 (1 - nu) / (2 - nu) with nu = 0.5
 * @source 09-D02, 09-D03, 09-D04, 09-D14 (derived, soft and power are assumptions); 01-L051 for the dermis; padShear: Mindlin 1949, equal bodies in contact, derived for a pad that keeps its volume
 * @limits bed was fitted with this sheet to the pressing law of file 09 for tips of 3 to 16 mm and dents up to 2 mm
 */
export const skinNumbers={bed:2.5,mean:65,soft:.1,power:1.5,widthFactor:2.25,widthPower:-.55,widthUnit:3,dermis:1.53,padShear:2/3,barRoom:260,barMargin:1.5,barFuzz:.1}

/** Keeps a map coordinate just inside the map, because the last grid line has no neighbour to interpolate with.
 * @param {number} x - coordinate [rad]
 * @param {number} low - lower end of the map [rad]
 * @param {number} high - upper end of the map [rad]
 * @returns {number} coordinate inside the map [rad]
 * @equation min(max(x, low + 1e-9), high - 1e-9)
 * @source none, bookkeeping for surface() in lab/grid.js
 * @limits points outside are moved to the edge; callers must report them
 */
export const hold=(x,low,high)=>min(max(x,low+1e-9),high-1e-9)

/** The laws of the skin at one place, from the settings and the tissue there.
 * @param {object} settings - scalp settings, keys of evidence.js [unit of each key]
 * @param {object} tissue - {whole, dermis, fat} thickness, {press} pressing stiffness K of the region [mm, N]
 * @returns {object} A, S [N/mm], B, c3 [none], l0 [ratio], kn, ks [N/mm3], kc [N/mm2], h [mm] and the functions stretch, lift, press, side
 * @equation S = skinShear dermis / 1.53; kn = E / h; ks = G_fat / h_fat; kc = 2.5 K / 65
 * @source PLAN.md L1 to L5; 02-C08, 02-F20, 02-F21, 02-S01, 02-P01, 02-S23, 09-D04
 * @limits one sheet for skin, fat and galea; small-strain numbers come from foreheads, not from haired scalp
 */
export function skinLaws(settings,tissue){
 const A=settings.skinTension,B=settings.skinLock,l0=settings.skinStretch,c3=settings.liftLock,h=tissue.whole
 const S=settings.skinShear*tissue.dermis/skinNumbers.dermis
 const kn=settings.skinSoftness*1e-3/h,ks=settings.fatShear*1e-3/tissue.fat
 const kc=skinNumbers.bed*settings.pressStiffness*tissue.press/skinNumbers.mean
 return {A,B,l0,c3,h,S,kn,ks,kc,
  /** Energy and tension of the sheet at two principal stretches, with the wrinkling rule.
   * @param {number} l1 - larger stretch from the slack state [ratio]
   * @param {number} l2 - smaller stretch from the slack state [ratio]
   * @returns {object} {energy, t1, t2}, tension per length at rest [N/mm]
   * @equation W = A/(2B) (exp(B (I-3)) - 1), I = l1^2 + l2^2 + 1/(l1 l2)^2; wrinkled if l2 < l1^(-1/2): I = l1^2 + 2/l1; slack if l1 <= 1
   * @source 02-C08 (derived fit); wrinkling: Pipkin 1986, relaxed energy of a membrane
   * @limits fitted up to a stretch of 1.32; no resistance to bending or to compression in the plane
   */
  stretch(l1,l2){
   if(l1<=1)return {energy:0,t1:0,t2:0}
   const wrinkled=l2*l2*l1<1,I=wrinkled?l1*l1+2/l1:l1*l1+l2*l2+1/(l1*l2)**2
   const g=A/2*exp(B*(I-3)),energy=A/(2*B)*(exp(B*(I-3))-1)
   if(wrinkled)return {energy,t1:l0*g*(2*l1-2/(l1*l1)),t2:0}
   return {energy,t1:l0*g*(2*l1-2/(l1**3*l2**2)),t2:l0*g*(2*l2-2/(l2**3*l1**2))}
  },
  /** Pull per area needed to lift the skin off its rest height.
   * @param {number} w - lift [mm]
   * @returns {number} pull per area [N/mm2]
   * @equation p = kn w (1 + c3 (w/h)^2)
   * @source 02-S01, 02-P01 for kn; c3 is an assumption, nobody measured a high lift
   * @limits w >= 0
   */
  lift:w=>kn*w*(1+c3*(w/h)**2),
  /** Push per area that answers a dent.
   * @param {number} depth - dent [mm]
   * @param {number} width - width of the pressing tip [mm]
   * @returns {number} push per area [N/mm2]
   * @equation p = kn d + kt kc max(0, d/h - 0.10)^1.5
   * @source 09-D01 to 09-D04, 09-D14, derived fit to forces and dents at the onset of discomfort
   * @limits depth >= 0; no data beyond d/h = 0.4
   */
  press:(depth,width)=>kn*depth+tipFactor(width)*kc*max(0,depth/h-skinNumbers.soft)**skinNumbers.power,
  /** Drag per area that answers a sideways shift of the skin over the galea.
   * @param {number} t - shift [mm]
   * @returns {number} drag per area [N/mm2]
   * @equation q = ks t (1 + c3 (t/h)^2)
   * @source 02-S23, 02-S24 for ks; c3 as for lifting (assumption)
   * @limits t >= 0
   */
  side:t=>ks*t*(1+c3*(t/h)**2)}
}

/** How much stiffer or softer the bed of springs must be under a tip of a given width.
 * @param {number} width - width of the tip [mm]
 * @returns {number} factor on the pressing springs [none]
 * @equation kt = 2.25 (D/3)^-0.55
 * @source 09-D14, derived: measured force grows with D^1.2, a bed of springs with about D^1.75 on this sheet
 * @limits fitted for 3 to 16 mm; it is 1 at 13.1 mm and never cut off outside that range
 */
export const tipFactor=width=>skinNumbers.widthFactor*(width/skinNumbers.widthUnit)**skinNumbers.widthPower

/** Shares and times of the skin's easing.
 * @param {object} settings - relaxFastShare, relaxFastTime, relaxSlowShare, relaxSlowTime [share, s]
 * @returns {object} {force, forceTime, creep, creepTime}: share of the force that eases and its time, share of a movement to which the resting shape creeps and its time [share, s]
 * @equation force on the skin = (1 - force) f(e - x) + force integral(exp(-(t - s) / forceTime) d f(e - x)), x' = (creep e - x) / creepTime, e = movement since rest, f = the laws L1 to L5
 * @source 02-V01, 02-V03, 02-V07, 02-V17, derived: all three tests are replayed in skin.test.mjs. First part: quasi-linear easing, second part: standard solid (both established)
 * @limits see limits: skin-easing
 */
export const relaxation=settings=>({force:settings.relaxFastShare,forceTime:settings.relaxFastTime,creep:settings.relaxSlowShare,creepTime:settings.relaxSlowTime})

/** Share of the first force that is left after a small movement was held still for a time.
 * @param {object} settings - scalp settings [unit of each key]
 * @param {number} time - time since the skin was moved [s]
 * @returns {number} share of the force at once [share]
 * @equation (1 - a)(1 - b + b E2) + a (E1 - b t1 / (t2 - t1) (E2 - E1)), a and t1 = force and its time, b and t2 = creep and its time, E = exp(-time / t)
 * @source 02-V01, 02-V03, 02-V07, 02-V17, derived: relaxation() for a held movement
 * @limits for small movements, where force grows in proportion; a strong pull eases more, because less stretch means much less force there
 */
export function relaxedShare(settings,time){
 const {force:a,forceTime:one,creep:b,creepTime:two}=relaxation(settings),fast=exp(-time/one),slow=exp(-time/two)
 return (1-a)*(1-b+b*slow)+a*(fast-b*one/(two-one)*(slow-fast))
}

/** Grid lines that are even near the middle and grow outwards.
 * @param {number} half - distance of the last line from the middle [mm]
 * @param {number} fine - half width of the even part [mm]
 * @param {number} cell - spacing in the even part [mm]
 * @param {number} growth - largest ratio of neighbouring spacings outside [ratio]
 * @returns {Array} positions of all lines, middle = 0 [mm]
 * @equation outside: step_k = s cell growth^k, s in (1/growth, 1] so that the last line lies at `half`
 * @source none, numerical choice; checked by halving the mesh in skin.test.mjs
 * @limits the even part is rounded to whole cells
 */
function gradedLines(half,fine,cell,growth){
 const inner=round(fine/cell),side=[],steps=[]
 for(let i=1;i<=inner;i++)side.push(i*cell)
 let step=cell,sum=0
 while(inner*cell+sum<half){step*=growth;sum+=step;steps.push(step)}
 let x=inner*cell
 for(const s of steps){x+=s*(half-inner*cell)/sum;side.push(x)}
 return [...side.slice().reverse().map(x=>-x),0,...side]
}

/** A chart that turns the head map so that its middle is the loaded place. The map itself shrinks to a point at both sides of the head.
 * Past the edge of the map the skin goes on at the height of the nearest edge, so a loc at the hairline is not pinned there.
 * @param {Function} surface - surface(u, v, out), point of the scalp [rad, mm]
 * @param {Array} center - [u, v] of the window [rad]
 * @param {Array} middle - middle of the head [mm]
 * @param {object} reach - {u, v} limits of the map [rad]
 * @returns {object} {unit [mm per rad], point(p, q, out, map) -> inside, find(u, v, out)}
 * @equation direction = c cos p cos q + a sin p + b cos p sin q; u = asin(x), v = atan2(y, z)
 * @source none, geometry; at center [0, 0] it is the map of lab/grid.js
 * @limits beyond the map: height of the edge, blended to the mean edge height towards the pole at the side; not the real cheek, ear or neck
 */
function turnedChart(surface,center,middle,reach){
 const [low,high]=reach.u,[first,last]=reach.v,gap=2*PI-(last-first),[u0,v0]=center,p3=new Float64Array(3)
 const c=[sin(u0),sin(v0)*cos(u0),cos(v0)*cos(u0)],a=[cos(u0),-sin(v0)*sin(u0),-cos(v0)*sin(u0)],b=[0,cos(v0),-sin(v0)]
 /** Distance of the scalp from the middle of the head.
  * @param {number} u - side coordinate [rad]
  * @param {number} v - front to back coordinate [rad]
  * @returns {number} distance [mm]
  * @equation |P(u, v) - middle|
  * @source lab/grid.js
  * @limits see limits: skin-map-edge
  */
 const height=(u,v)=>{
  surface(hold(u,low,high),hold(v,first,last),p3)
  return sqrt((p3[0]-middle[0])**2+(p3[1]-middle[1])**2+(p3[2]-middle[2])**2)
 }
 const mean=[low,high].map(u=>{let sum=0;for(let i=0;i<48;i++)sum+=height(u,first+(last-first)*(i+.5)/48);return sum/48})
 return {unit:height(u0,v0),
  /** Point of the scalp at a place of the turned chart.
   * @param {number} p - side coordinate from the window's middle [rad]
   * @param {number} q - other coordinate from the window's middle [rad]
   * @param {Array} out - receives [x, y, z] [mm]
   * @param {Array} map - receives the place on the head map, kept on the map [rad]
   * @returns {boolean} true on the map, false past its edge [none]
   * @equation see turnedChart
   * @source none, geometry
   * @limits see limits: skin-map-edge
   */
  point(p,q,out,map){
   const x=c[0]*cos(p)*cos(q)+a[0]*sin(p)+b[0]*cos(p)*sin(q)
   const y=c[1]*cos(p)*cos(q)+a[1]*sin(p)+b[1]*cos(p)*sin(q)
   const z=c[2]*cos(p)*cos(q)+a[2]*sin(p)+b[2]*cos(p)*sin(q)
   const u=asin(min(1,max(-1,x))),v=atan2(y,z),inside=u>=low&&u<=high&&v>=first&&v<=last
   const share=v>=first&&v<=last?-1:(((v-last)%(2*PI)+2*PI)%(2*PI))/gap,near=share<0?v:share<.5?last:first
   let r=share<0?height(u,v):(1-share)*height(u,last)+share*height(u,first)
   if(u<low||u>high){const s=cos(u)/cos(u<low?low:high);r=s*r+(1-s)*mean[u<low?0:1]}
   out[0]=middle[0]+r*x;out[1]=middle[1]+r*y;out[2]=middle[2]+r*z
   map[0]=hold(u,low,high);map[1]=hold(near,first,last)
   return inside
  },
  /** Place in the turned chart of a place on the head map.
   * @param {number} u - side coordinate [rad]
   * @param {number} v - front to back coordinate [rad]
   * @param {Array} out - receives the place in the window's chart [rad]
   * @returns {undefined} fills out
   * @equation inverse of point
   * @source none, geometry
   * @limits rounding is kept out of asin
   */
  find(u,v,out){
   const x=sin(u),y=sin(v)*cos(u),z=cos(v)*cos(u)
   out[0]=asin(min(1,max(-1,a[0]*x+a[1]*y+a[2]*z)))
   out[1]=atan2(b[0]*x+b[1]*y+b[2]*z,c[0]*x+c[1]*y+c[2]*z)
  }}
}

/** A chart for a surface that is not a head, such as a flat test sheet: the window lies straight on (u, v).
 * @param {Function} surface - surface(u, v, out) [mm]
 * @param {Array} center - [u, v] of the window [unit of the surface]
 * @returns {object} {unit, point(p, q, out, map) -> true, find(u, v, out)} [mm per unit]
 * @equation u = u0 + p, v = v0 + q
 * @source none, geometry for tests
 * @limits the surface must answer everywhere in the window and have the same scale in u and v at its middle
 */
function plainChart(surface,center){
 const a=new Float64Array(3),b=new Float64Array(3),[u0,v0]=center,d=1e-3
 surface(u0-d,v0,a);surface(u0+d,v0,b)
 return {unit:sqrt((b[0]-a[0])**2+(b[1]-a[1])**2+(b[2]-a[2])**2)/(2*d),
  /** Point of the surface at a place of the window.
   * @param {number} p - first coordinate from the middle [unit of the surface]
   * @param {number} q - second coordinate from the middle [unit of the surface]
   * @param {Array} out - receives [x, y, z] [mm]
   * @param {Array} map - receives the place on the surface [unit of the surface]
   * @returns {boolean} always true [none]
   * @equation u = u0 + p, v = v0 + q
   * @source none, geometry
   * @limits none
   */
  point(p,q,out,map){map[0]=u0+p;map[1]=v0+q;surface(map[0],map[1],out);return true},
  /** Place in the window of a place on the surface.
   * @param {number} u - first coordinate [unit of the surface]
   * @param {number} v - second coordinate [unit of the surface]
   * @param {Array} out - receives the place in the window [unit of the surface]
   * @returns {undefined} fills out
   * @equation p = u - u0, q = v - v0
   * @source none, geometry
   * @limits none
   */
  find(u,v,out){out[0]=u-u0;out[1]=v-v0}}
}

/** Cuts a window out of the scalp and lays a graded grid of skin points over it.
 * @param {object} options - what to cut out and how fine [see below]
 * @param {Function} options.surface - surface(u, v, out), point of the scalp [rad, mm]
 * @param {Function} options.tissueAt - tissueAt(u, v, settings), gives {whole, dermis, fat, press} [mm, N]
 * @param {Function} options.slideTaper - slideTaper(u, v), share of the glide [share]
 * @param {Array} options.center - middle of the window [rad]
 * @param {number} options.half - distance of the edge from the middle [mm]
 * @param {number} options.fine - half width of the evenly spaced part [mm]
 * @param {number} options.cell - spacing there [mm]
 * @param {number} options.growth - largest ratio of neighbouring spacings outside [ratio]
 * @param {object} options.settings - scalp settings, handed on to tissueAt [unit of each key]
 * @param {object} options.reach - {u, v} ends of the head map [rad]
 * @param {Array} options.middle - middle of the head, or null for a flat test sheet [mm]
 * @returns {object} {nu, nv, count, us, vs (grid lines in the window's own chart), nodeU, nodeV, rest 3n, normal 3n, area n, triangles, fixed n, outside n, beyond, whole, dermis, fat, press, taper n, find(u, v, out)} [rad, mm, mm2, N]
 * @equation area of a node = a quarter of each cell around it
 * @source none, numerical choice; thickness and region from regions.js, shape from lab/grid.js
 * @limits points past the edge of the head map are continued at edge height and counted in `beyond`; the outer rim (fixed) does not move against the galea
 */
export function makeWindow({surface,tissueAt,slideTaper,center,half=55,fine=14,cell=1.4,growth=1.25,settings,reach=headReach,middle=headMiddle}){
 const chart=middle?turnedChart(surface,center,middle,reach):plainChart(surface,center)
 const lines=gradedLines(half,fine,cell,growth).map(x=>x/chart.unit),nu=lines.length,nv=nu,count=nu*nv
 const us=Float64Array.from(lines),vs=Float64Array.from(lines),rest=new Float64Array(3*count),normal=new Float64Array(3*count),area=new Float64Array(count)
 const nodeU=new Float64Array(count),nodeV=new Float64Array(count),fixed=new Uint8Array(count),outside=new Uint8Array(count)
 const whole=new Float64Array(count),dermis=new Float64Array(count),fat=new Float64Array(count),press=new Float64Array(count),taper=new Float64Array(count)
 const point=[0,0,0],map=[0,0]
 let beyond=0
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
  const n=j*nu+i
  if(!chart.point(us[i],vs[j],point,map)){outside[n]=1;beyond++}
  rest.set(point,3*n);nodeU[n]=map[0];nodeV[n]=map[1]
  const tissue=tissueAt(map[0],map[1],settings)
  whole[n]=tissue.whole;dermis[n]=tissue.dermis;fat[n]=tissue.fat;press[n]=tissue.press;taper[n]=slideTaper(map[0],map[1])
  if(i===0||j===0||i===nu-1||j===nv-1)fixed[n]=1
 }
 const triangles=new Uint32Array(6*(nu-1)*(nv-1)),corner=[0,0,0]
 /** Adds twice the area vector of a triangle to the normals of its corners.
  * @param {number} a - first corner [none]
  * @param {number} b - second corner [none]
  * @param {number} c - third corner [none]
  * @returns {number} area of the triangle [mm2]
  * @equation |(b - a) x (c - a)| / 2
  * @source none, geometry
  * @limits none
  */
 const facet=(a,b,c)=>{
  const ux=rest[3*b]-rest[3*a],uy=rest[3*b+1]-rest[3*a+1],uz=rest[3*b+2]-rest[3*a+2],vx=rest[3*c]-rest[3*a],vy=rest[3*c+1]-rest[3*a+1],vz=rest[3*c+2]-rest[3*a+2]
  corner[0]=uy*vz-uz*vy;corner[1]=uz*vx-ux*vz;corner[2]=ux*vy-uy*vx
  for(const n of [a,b,c])for(let k=0;k<3;k++)normal[3*n+k]+=corner[k]
  return sqrt(corner[0]**2+corner[1]**2+corner[2]**2)/2
 }
 for(let j=0,t=0;j<nv-1;j++)for(let i=0;i<nu-1;i++){
  const a=j*nu+i,b=a+1,c=a+nu,d=c+1
  const cellArea=(facet(a,b,d)+facet(a,d,c)+facet(a,b,c)+facet(b,d,c))/2
  for(const n of [a,b,c,d])area[n]+=cellArea/4
  triangles.set((i+j)%2?[a,b,c,b,d,c]:[a,b,d,a,d,c],t);t+=6
 }
 for(let n=0;n<count;n++){
  const s=1/sqrt(normal[3*n]**2+normal[3*n+1]**2+normal[3*n+2]**2)
  for(let k=0;k<3;k++)normal[3*n+k]*=s
 }
 return {nu,nv,count,us,vs,nodeU,nodeV,rest,normal,area,triangles,fixed,outside,beyond,whole,dermis,fat,press,taper,center,half,fine,cell,surface,reach:middle?reach:null,find:chart.find}
}

/** Stiffness of the grid as 3 x 3 blocks, each node with its eight neighbours, and an incomplete factor of it.
 * One node keeps its own block and the blocks to its four later neighbours: right, upper left, up, upper right.
 */
class GridMatrix{
 /** Reserves all storage once.
  * @param {number} nu - nodes along u [none]
  * @param {number} nv - nodes along v [none]
  * @returns {GridMatrix} empty matrix [N/mm]
  * @equation none, bookkeeping
  * @source none
  * @limits the outer rim of the grid is never an unknown
  */
 constructor(nu,nv){
  this.nu=nu;this.nv=nv;this.count=nu*nv
  this.K=new Float64Array(45*this.count)
  this.U=new Float64Array(45*this.count)
  this.V=new Float64Array(36*this.count)
  this.P=new Float64Array(9*this.count)
 }
 /** Product of the matrix with a vector.
  * @param {Float64Array} x - movement, 3 per node [mm]
  * @param {Float64Array} y - result, 3 per node [N]
  * @returns {undefined} fills y
  * @equation y = K x, using K(b, a) = K(a, b)^T
  * @source none, linear algebra
  * @limits none
  */
 multiply(x,y){
  const {nu,nv,K}=this,w=3*nu
  for(let i=0,n=3*this.count;i<n;i++)y[i]=0
  for(let j=1;j<nv-1;j++){
   let e0=0,e1=0,e2=0
   for(let i=1,n=j*nu+1;i<nu-1;i++,n++){
    const a=3*n,k=45*n,x0=x[a],x1=x[a+1],x2=x[a+2],b=a+3,c=a+w-3,d=a+w,e=d+3
    const b0=x[b],b1=x[b+1],b2=x[b+2],c0=x[c],c1=x[c+1],c2=x[c+2],d0=x[d],d1=x[d+1],d2=x[d+2],f0=x[e],f1=x[e+1],f2=x[e+2]
    y[a]+=e0+K[k]*x0+K[k+1]*x1+K[k+2]*x2+K[k+9]*b0+K[k+10]*b1+K[k+11]*b2+K[k+18]*c0+K[k+19]*c1+K[k+20]*c2+K[k+27]*d0+K[k+28]*d1+K[k+29]*d2+K[k+36]*f0+K[k+37]*f1+K[k+38]*f2
    y[a+1]+=e1+K[k+3]*x0+K[k+4]*x1+K[k+5]*x2+K[k+12]*b0+K[k+13]*b1+K[k+14]*b2+K[k+21]*c0+K[k+22]*c1+K[k+23]*c2+K[k+30]*d0+K[k+31]*d1+K[k+32]*d2+K[k+39]*f0+K[k+40]*f1+K[k+41]*f2
    y[a+2]+=e2+K[k+6]*x0+K[k+7]*x1+K[k+8]*x2+K[k+15]*b0+K[k+16]*b1+K[k+17]*b2+K[k+24]*c0+K[k+25]*c1+K[k+26]*c2+K[k+33]*d0+K[k+34]*d1+K[k+35]*d2+K[k+42]*f0+K[k+43]*f1+K[k+44]*f2
    e0=K[k+9]*x0+K[k+12]*x1+K[k+15]*x2;e1=K[k+10]*x0+K[k+13]*x1+K[k+16]*x2;e2=K[k+11]*x0+K[k+14]*x1+K[k+17]*x2
    y[c]+=K[k+18]*x0+K[k+21]*x1+K[k+24]*x2;y[c+1]+=K[k+19]*x0+K[k+22]*x1+K[k+25]*x2;y[c+2]+=K[k+20]*x0+K[k+23]*x1+K[k+26]*x2
    y[d]+=K[k+27]*x0+K[k+30]*x1+K[k+33]*x2;y[d+1]+=K[k+28]*x0+K[k+31]*x1+K[k+34]*x2;y[d+2]+=K[k+29]*x0+K[k+32]*x1+K[k+35]*x2
    y[e]+=K[k+36]*x0+K[k+39]*x1+K[k+42]*x2;y[e+1]+=K[k+37]*x0+K[k+40]*x1+K[k+43]*x2;y[e+2]+=K[k+38]*x0+K[k+41]*x1+K[k+44]*x2
   }
  }
 }
 /** Incomplete block factor. Fill between nodes two apart is not stored; its sum is put on the diagonal so that smooth movement is still right.
  * @param {number} keep - share of the lost fill that goes to the diagonal [share]
  * @param {number} raise - share added to the diagonal when the plain factor fails [share]
  * @returns {boolean} false when a pivot block is not positive
  * @equation M = (U + P)^T P^-1 (U + P), D_b -= B_ab^T P_a B_ac
  * @source block form of the modified incomplete Cholesky factor, Gustafsson 1978 (established numerical method)
  * @limits only steers the solver, never changes the answer
  */
 factor(keep,raise){
  const {nu,nv,U,V,P}=this
  U.set(this.K)
  if(raise)for(let k=0;k<U.length;k+=45){U[k]*=1+raise;U[k+4]*=1+raise;U[k+8]*=1+raise}
  for(let j=1;j<nv-1;j++)for(let i=1,n=j*nu+1;i<nu-1;i++,n++){
   const k=45*n,p=9*n,v=36*n
   const a=U[k],b=(U[k+1]+U[k+3])/2,c=(U[k+2]+U[k+6])/2,d=U[k+4],e=(U[k+5]+U[k+7])/2,f=U[k+8]
   const m0=d*f-e*e,m1=c*e-b*f,m2=b*e-c*d,det=a*m0+b*m1+c*m2
   if(!(a>0&&a*d-b*b>0&&det>0))return false
   const s=1/det
   const p0=m0*s,p1=m1*s,p2=m2*s,p4=(a*f-c*c)*s,p5=(b*c-a*e)*s,p8=(a*d-b*b)*s
   P[p]=p0;P[p+1]=P[p+3]=p1;P[p+2]=P[p+6]=p2;P[p+4]=p4;P[p+5]=P[p+7]=p5;P[p+8]=p8
   for(let t=0;t<4;t++){
    const q=k+9+9*t,r=v+9*t
    for(let h=0;h<3;h++){
     const x=U[q+h],y=U[q+3+h],z=U[q+6+h]
     V[r+h]=p0*x+p1*y+p2*z;V[r+3+h]=p1*x+p4*y+p5*z;V[r+6+h]=p2*x+p5*y+p8*z
    }
   }
   const east=45*(n+1),left=45*(n+nu-1),up=45*(n+nu),right=45*(n+nu+1)
   this.take(k+9,v,east,1);this.take(k+18,v+9,left,1);this.take(k+27,v+18,up,1);this.take(k+36,v+27,right,1)
   this.take(k+9,v+18,east+18,1);this.take(k+9,v+27,east+27,1);this.take(k+18,v+18,left+9,1);this.take(k+27,v+27,up+9,1)
   if(keep){
    this.lump(k+9,v+9,east,left,keep);this.lump(k+18,v+27,left,right,keep)
   }
  }
  return true
 }
 /** Subtracts one product of blocks from the factor.
  * @param {number} b - place of the left block in U [none]
  * @param {number} v - place of the right block in V [none]
  * @param {number} t - place of the target block in U [none]
  * @param {number} s - scale [none]
  * @returns {undefined} changes U
  * @equation U_t -= s B^T V
  * @source none, linear algebra
  * @limits none
  */
 take(b,v,t,s){
  const {U,V}=this
  for(let r=0;r<3;r++){
   const x=s*U[b+r],y=s*U[b+3+r],z=s*U[b+6+r]
   U[t+3*r]-=x*V[v]+y*V[v+3]+z*V[v+6];U[t+3*r+1]-=x*V[v+1]+y*V[v+4]+z*V[v+7];U[t+3*r+2]-=x*V[v+2]+y*V[v+5]+z*V[v+8]
  }
 }
 /** Puts the sum of a fill block that is not stored on two diagonals.
  * @param {number} b - place of the left block in U [none]
  * @param {number} v - place of the right block in V [none]
  * @param {number} one - place of the first diagonal block [none]
  * @param {number} two - place of the second diagonal block [none]
  * @param {number} s - share that is kept [share]
  * @returns {undefined} changes U
  * @equation D -= s (F + F^T) / 2, F = B^T V
  * @source Gustafsson 1978, block form with the symmetric part (own choice)
  * @limits only steers the solver
  */
 lump(b,v,one,two,s){
  const {U,V}=this
  for(let r=0;r<3;r++)for(let c=0;c<3;c++){
   const f=s*(U[b+r]*V[v+c]+U[b+3+r]*V[v+3+c]+U[b+6+r]*V[v+6+c])/2
   U[one+3*r+c]-=f;U[one+3*c+r]-=f;U[two+3*r+c]-=f;U[two+3*c+r]-=f
  }
 }
 /** Solves with the incomplete factor.
  * @param {Float64Array} r - right side, 3 per node [N]
  * @param {Float64Array} z - result, 3 per node [mm]
  * @returns {undefined} fills z
  * @equation z = M^-1 r, one sweep forward and one backward
  * @source none, linear algebra
  * @limits none
  */
 apply(r,z){
  const {nu,nv,V,P}=this,w=3*nu
  for(let i=0,n=3*this.count;i<n;i++)z[i]=r[i]
  for(let j=1;j<nv-1;j++)for(let i=1,n=j*nu+1;i<nu-1;i++,n++){
   const a=3*n,v=36*n,p=9*n,x=z[a],y=z[a+1],q=z[a+2],b=a+3,c=a+w-3,d=a+w,e=d+3
   z[b]-=V[v]*x+V[v+3]*y+V[v+6]*q;z[b+1]-=V[v+1]*x+V[v+4]*y+V[v+7]*q;z[b+2]-=V[v+2]*x+V[v+5]*y+V[v+8]*q
   z[c]-=V[v+9]*x+V[v+12]*y+V[v+15]*q;z[c+1]-=V[v+10]*x+V[v+13]*y+V[v+16]*q;z[c+2]-=V[v+11]*x+V[v+14]*y+V[v+17]*q
   z[d]-=V[v+18]*x+V[v+21]*y+V[v+24]*q;z[d+1]-=V[v+19]*x+V[v+22]*y+V[v+25]*q;z[d+2]-=V[v+20]*x+V[v+23]*y+V[v+26]*q
   z[e]-=V[v+27]*x+V[v+30]*y+V[v+33]*q;z[e+1]-=V[v+28]*x+V[v+31]*y+V[v+34]*q;z[e+2]-=V[v+29]*x+V[v+32]*y+V[v+35]*q
   z[a]=P[p]*x+P[p+1]*y+P[p+2]*q;z[a+1]=P[p+3]*x+P[p+4]*y+P[p+5]*q;z[a+2]=P[p+6]*x+P[p+7]*y+P[p+8]*q
  }
  for(let j=nv-2;j>0;j--)for(let i=nu-2,n=j*nu+nu-2;i>0;i--,n--){
   const a=3*n,v=36*n,b=a+3,c=a+w-3,d=a+w,e=d+3
   const b0=z[b],b1=z[b+1],b2=z[b+2],c0=z[c],c1=z[c+1],c2=z[c+2],d0=z[d],d1=z[d+1],d2=z[d+2],e0=z[e],e1=z[e+1],e2=z[e+2]
   z[a]-=V[v]*b0+V[v+1]*b1+V[v+2]*b2+V[v+9]*c0+V[v+10]*c1+V[v+11]*c2+V[v+18]*d0+V[v+19]*d1+V[v+20]*d2+V[v+27]*e0+V[v+28]*e1+V[v+29]*e2
   z[a+1]-=V[v+3]*b0+V[v+4]*b1+V[v+5]*b2+V[v+12]*c0+V[v+13]*c1+V[v+14]*c2+V[v+21]*d0+V[v+22]*d1+V[v+23]*d2+V[v+30]*e0+V[v+31]*e1+V[v+32]*e2
   z[a+2]-=V[v+6]*b0+V[v+7]*b1+V[v+8]*b2+V[v+15]*c0+V[v+16]*c1+V[v+17]*c2+V[v+24]*d0+V[v+25]*d1+V[v+26]*d2+V[v+33]*e0+V[v+34]*e1+V[v+35]*e2
  }
 }
}

/** The skin of one window as an elastic sheet, with everything that pulls or pushes on it.
 * Movement is measured against the galea: d = e + slide of the scalp. The stiffness of the slide lives in the cap, so it is not counted twice.
 */
export class SkinSheet{
 /** Prepares every constant and all storage, so that solving needs no new memory.
  * @param {object} mesh - window from makeWindow [mm]
  * @param {object} settings - scalp settings [unit of each key]
  * @param {object} options - choices of the solver [see below]
  * @param {number} options.tolerance - left-over force over applied force that counts as balance [share]
  * @param {number} options.least - left-over force that always counts as balance [N]
  * @returns {SkinSheet} skin at rest
  * @equation none, bookkeeping
  * @source PLAN.md L1 to L5, L7
  * @limits settings are read once; make a new sheet when they change
  */
 constructor(mesh,settings,{tolerance=1e-4,least=1e-6}={}){
  const {nu,nv,count:n,area}=mesh
  this.mesh=mesh;this.settings=settings;this.tolerance=tolerance;this.least=least;this.arm=10
  this.e=new Float64Array(3*n);this.d=new Float64Array(3*n);this.start=new Float64Array(3*n);this.kept=new Float64Array(3*n)
  this.elastic=new Float64Array(3*n);this.idle=new Float64Array(3*n);this.outer=new Float64Array(3*n)
  this.loads=new Float64Array(3*n)
  // e = movement since rest, crept = how far the resting shape has followed it, strained = what is left to strain the skin; memory = the part of the force that is still easing
  this.strained=new Float64Array(3*n);this.crept=new Float64Array(3*n);this.gone=new Float64Array(3*n);this.memory=new Float64Array(3*n);this.elasticOld=new Float64Array(3*n);this.past=new Float64Array(3*n);this.before=new Float64Array(3*n)
  this.time=relaxation(settings);this.ease={force:1,creep:1,gain:0};this.kappa=1;this.taken=1;this.begun=0
  this.matrix=new GridMatrix(nu,nv);this.shearPart=new Float64Array(45*n)
  this.slide=new Float64Array(9*n)
  this.bed=new Float64Array(6*n)
  for(let i=0;i<n;i++){
   const law=skinLaws(settings,{whole:mesh.whole[i],dermis:mesh.dermis[i],fat:mesh.fat[i],press:mesh.press[i]}),a=area[i]
   this.bed.set([a*law.kn,law.c3/law.h**2,a*law.ks,a*law.kc,skinNumbers.soft,1/law.h],6*i)
  }
  this.A=settings.skinTension;this.B=settings.skinLock;this.L=settings.skinStretch**2
  this.buildElements()
  this.rim=[]
  for(let i=0;i<n;i++)if(mesh.fixed[i])this.rim.push(i)
  this.nodeStretch=new Float64Array(n);this.nodeShare=new Float64Array(n)
  this.contact=new Float64Array(24*n);this.lean=new Float64Array(3*n);this.cover=new Float64Array(n);this.grip=new Float64Array(3*n);this.sliding=new Uint8Array(n);this.atLimit=new Uint8Array(n);this.hold=new Float64Array(n)
  this.touching=new Int32Array(n);this.touchCount=0
  this.touched=new Int32Array(n);this.touchIndex=new Int32Array(n).fill(-1);this.touchedCount=0;this.tieTouched=0
  this.tip=null;this.tipBefore=new Float64Array(3);this.tipKnown=false;this.tipAxis=new Float64Array(3)
  this.scalpCap=null;this.farPull=new Float64Array(3)
  this.bowLeft=new Float64Array(3);this.springMove=new Float64Array(6);this.turnLoad=new Float64Array(3);this.lean4=new Float64Array(4);this.springWay=new Float64Array(36);this.springPart=new Float64Array(36);this.kernel={Q:new Float64Array(18),T:new Float64Array(9),slopes:new Float64Array(7),H:new Float64Array(49),ways:new Float64Array(21),pulls:new Float64Array(21)}
  this.damp=0;this.gripFit=.01;this.gripLimit=30;this.lumping=.95;this.newtonLimit=100;this.cgLimit=600;this.roundLimit=12
  this.spot=new Float64Array(2);this.neck=new Float64Array(36);this.corner=new Float64Array(4);this.strainKnown=false
  this.report={converged:true,newton:0,cg:0,eased:0,residualN:0,limitN:0,balanceN:0,tipForce:new Float64Array(3),leashN:0,slipping:false,tipSlipShare:0,tipSquashMm:0,barN:0,gripGap:0,leashSlipMm:0,tiesOutside:0,tiesMoved:0,reason:''}
  this.setBodies([]);this.setTies({uv:[],body:[],local:[],law:null})
  this.stretchForces();this.idle.set(this.elastic)
 }
 /** Lists the triangles of the sheet with their shape, and assembles the constant shear part of the stiffness.
  * @returns {undefined} fills element, place, shape, shearPart
  * @equation shear energy = S/2 |grad(n d)|^2 per area, n = normal of the resting triangle, so a shift of the whole skin costs nothing
  * @source PLAN.md L2; constant-strain triangle (established finite element)
  * @limits flat triangles; error of the loc tent under halving is printed by skin.test.mjs
  */
 buildElements(){
  const {nu,nv,rest,dermis}=this.mesh,count=2*(nu-1)*(nv-1)
  this.elementCount=count;this.element=new Int32Array(3*count);this.place=new Int32Array(3*count);this.shape=new Float64Array(14*count);this.state=new Float64Array(8*count)
  /** Place of a neighbour's block inside a node's row of the matrix.
   * @param {number} gap - node number of the neighbour minus that of the node [none]
   * @returns {number} offset [none]
   * @equation right 9, upper left 18, up 27, upper right 36
   * @source none, bookkeeping
   * @limits none
   */
  const slot=gap=>gap===1?9:gap===nu-1?18:gap===nu?27:36
  let t=0
  /** Stores one triangle and adds its share of the shear stiffness.
   * @param {number} a - first corner [none]
   * @param {number} b - second corner [none]
   * @param {number} c - third corner [none]
   * @returns {undefined} fills the lists of the triangle
   * @equation see buildElements
   * @source PLAN.md L2
   * @limits none
   */
  const add=(a,b,c)=>{
   const u=[0,1,2].map(k=>rest[3*b+k]-rest[3*a+k]),v=[0,1,2].map(k=>rest[3*c+k]-rest[3*a+k])
   const m=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],size=sqrt(m[0]**2+m[1]**2+m[2]**2),l=sqrt(u[0]**2+u[1]**2+u[2]**2)
   const p=(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/l,h=size/l,area=size/2
   const shear=area*this.settings.skinShear*(dermis[a]+dermis[b]+dermis[c])/3/skinNumbers.dermis,normal=m.map(x=>x/size)
   const g=[1/l,-p/(l*h),1/h]
   this.element.set([3*a,3*b,3*c],3*t);this.place.set([45*a+slot(b-a),45*b+slot(c-b),45*a+slot(c-a)],3*t)
   this.shape.set([...g,...u,...v,...normal,area,shear],14*t)
   const G=[[-g[0],-g[1]-g[2]],[g[0],g[1]],[0,g[2]]],K=this.shearPart
   /** Adds the shear stiffness between two corners.
    * @param {number} at - place of the block [none]
    * @param {number} i - first corner [none]
    * @param {number} j - second corner [none]
    * @returns {undefined} changes shearPart
    * @equation K += S area (G_i . G_j) n n^T
    * @source PLAN.md L2
    * @limits none
    */
   const block=(at,i,j)=>{const s=shear*(G[i][0]*G[j][0]+G[i][1]*G[j][1]);for(let r=0;r<3;r++)for(let q=0;q<3;q++)K[at+3*r+q]+=s*normal[r]*normal[q]}
   block(45*a,0,0);block(45*b,1,1);block(45*c,2,2);block(this.place[3*t],0,1);block(this.place[3*t+1],1,2);block(this.place[3*t+2],0,2)
   t++
  }
  for(let j=0;j<nv-1;j++)for(let i=0;i<nu-1;i++){
   const a=j*nu+i,b=a+1,c=a+nu,d=c+1
   if((i+j)%2){add(a,b,c);add(b,c,d)}
   else{add(a,b,d);add(a,c,d)}
  }
 }
 /** Takes off the part of the movement to which the resting shape has crept.
  * @returns {undefined} fills strained
  * @equation strained = taken e - gone
  * @source see beginStep
  * @limits see limits: skin-easing-flat
  */
 strainNow(){
  const {e,strained,gone,taken}=this
  for(let i=0;i<e.length;i++)strained[i]=taken*e[i]-gone[i]
 }
 /** Forces of the stretched and sheared skin at the present shape.
  * @returns {boolean} false when a trial step stretched the skin so far that the numbers overflow
  * @equation with strained in place of e (see strainNow), dW/dF per triangle: taut G = L 1 - q C^-1, q = 1/(L^2 det C); wrinkled G = L (1 - s^(-3/2)) N N^T, s = L c1; slack 0; L = l0^2, C = F^T F
  * @source PLAN.md L1 and L2; Pipkin 1986 for wrinkling
  * @limits no resistance to bending or to compression; the solver shortens a step that overflows, the law itself is never cut off
  */
 stretchForces(){
  const {element,shape,state,strained:e,elastic,A,B,L,elementCount}=this
  this.strainNow();elastic.fill(0)
  for(let t=0,k=0,m=0,q3=0;t<elementCount;t++,k+=14,m+=8,q3+=3){
   const a=element[q3],b=element[q3+1],c=element[q3+2]
   const ux=e[b]-e[a],uy=e[b+1]-e[a+1],uz=e[b+2]-e[a+2],vx=e[c]-e[a],vy=e[c+1]-e[a+1],vz=e[c+2]-e[a+2]
   const g1=shape[k],g2=shape[k+1],g3=shape[k+2],px=shape[k+3]+ux,py=shape[k+4]+uy,pz=shape[k+5]+uz
   const f0=px*g1,f1=py*g1,f2=pz*g1
   const h0=px*g2+(shape[k+6]+vx)*g3,h1=py*g2+(shape[k+7]+vy)*g3,h2=pz*g2+(shape[k+8]+vz)*g3
   const c11=f0*f0+f1*f1+f2*f2,c12=f0*h0+f1*h1+f2*h2,c22=h0*h0+h1*h1+h2*h2,J=c11*c22-c12*c12,area=shape[k+12]
   const q=1/(L*L*J),qJ=q/J
   let G11=L-qJ*c22,G22=L-qJ*c11,G12=qJ*c12,I=L*(c11+c22)+q,kind=0
   if(!(G11+G22>=0&&G11*G22-G12*G12>=0)){
    const half=(c11+c22)/2,dif=(c11-c22)/2,rad=sqrt(dif*dif+c12*c12),s=L*(half+rad)
    if(s<=1)kind=2
    else{
     const root=1/sqrt(s),g=L*(1-root/s)
     kind=1;I=s+2*root;G11=g*(1+dif/rad)/2;G22=g*(1-dif/rad)/2;G12=g*c12/rad/2
    }
   }
   state[m]=f0;state[m+1]=f1;state[m+2]=f2;state[m+3]=h0;state[m+4]=h1;state[m+5]=h2;state[m+7]=kind
   const nx=shape[k+9],ny=shape[k+10],nz=shape[k+11],wa=nx*ux+ny*uy+nz*uz,wb=nx*vx+ny*vy+nz*vz,sx=wa*g1,sy=wa*g2+wb*g3,S=shape[k+13]
   let sb=S*(sx*g1+sy*g2),sc=S*sy*g3
   let bx=sb*nx,by=sb*ny,bz=sb*nz,cx=sc*nx,cy=sc*ny,cz=sc*nz
   if(kind<2){
    const psi=A/2*exp(B*(I-3))*area
    if(!(psi<1e250))return false
    state[m+6]=psi
    const w1=2*psi*(G11*g1+G12*g2),w2=2*psi*(G12*g1+G22*g2),z1=2*psi*G12*g3,z2=2*psi*G22*g3
    bx+=w1*f0+w2*h0;by+=w1*f1+w2*h1;bz+=w1*f2+w2*h2
    cx+=z1*f0+z2*h0;cy+=z1*f1+z2*h1;cz+=z1*f2+z2*h2
   }else state[m+6]=0
   elastic[b]+=bx;elastic[b+1]+=by;elastic[b+2]+=bz;elastic[c]+=cx;elastic[c+1]+=cy;elastic[c+2]+=cz
   elastic[a]-=bx+cx;elastic[a+1]-=by+cy;elastic[a+2]-=bz+cz
  }
  return true
 }
 /** Adds the forces of the tissue below the skin, and takes off the tension that was already in balance at rest.
  * @returns {undefined} changes elastic
  * @equation lift kn w (1 + c3 (w/h)^2), dent kn w - kt kc (|w|/h - 0.1)^1.5, sideways ks t (1 + c3 (t/h)^2), times node area; minus the nodal force at rest
  * @source PLAN.md L3, L4, L5 and the balance at rest in L1
  * @limits springs at the nodes; directions stay those of the resting skin
  */
 floorForces(){
  const {strained:e,elastic,idle,bed}=this,{normal,count}=this.mesh,kt=this.tip?tipFactor(this.tip.width??2*this.tip.radius):1
  for(let n=0,a=0,k=0;n<count;n++,a+=3,k+=6){
   const x=e[a],y=e[a+1],z=e[a+2],nx=normal[a],ny=normal[a+1],nz=normal[a+2],w=x*nx+y*ny+z*nz,ww=w*w,tt=x*x+y*y+z*z-ww,c=bed[k+1]
   const s=bed[k+2]*(1+c*tt)
   let p=bed[k]*w
   if(w>0)p*=1+c*ww
   else{const over=-w*bed[k+5]-bed[k+4];if(over>0)p-=kt*bed[k+3]*over*sqrt(over)}
   const f=p-s*w
   elastic[a]+=s*x+f*nx-idle[a];elastic[a+1]+=s*y+f*ny-idle[a+1];elastic[a+2]+=s*z+f*nz-idle[a+2]
  }
 }
 /** Stiffness of the stretched skin at the shape of the last call of stretchForces.
  * @returns {undefined} adds to the matrix, times kappa taken (see beginStep)
  * @equation exact second derivative of W. It never turns negative, because W grows with C and is convex in C, and C is convex in the shape
  * @source derived here from L1; checked against finite differences in skin.test.mjs
  * @limits jumps where a triangle changes between taut, wrinkled and slack; Newton steps handle that
  */
 stretchStiffness(){
  const {element,place,shape,state,B,L,elementCount}=this,kappa=this.kappa*this.taken,K=this.matrix.K,X=this.block11,Y=this.block12,Z=this.block22
  for(let t=0,k=0,m=0,q3=0;t<elementCount;t++,k+=14,m+=8,q3+=3){
   const kind=state[m+7]
   if(kind===2)continue
   const psi=state[m+6]*kappa,g1=shape[k],g2=shape[k+1],g3=shape[k+2]
   const f0=state[m],f1=state[m+1],f2=state[m+2],h0=state[m+3],h1=state[m+4],h2=state[m+5]
   const c11=f0*f0+f1*f1+f2*f2,c12=f0*h0+f1*h1+f2*h2,c22=h0*h0+h1*h1+h2*h2
   if(kind===0){
    const iJ=1/(c11*c22-c12*c12),q=iJ/(L*L)
    // contravariant vectors, their values at the two free corners, and p = L F g - q h
    const u0=(f0*c22-h0*c12)*iJ,u1=(f1*c22-h1*c12)*iJ,u2=(f2*c22-h2*c12)*iJ,v0=(h0*c11-f0*c12)*iJ,v1=(h1*c11-f1*c12)*iJ,v2=(h2*c11-f2*c12)*iJ
    const b0=u0*g1+v0*g2,b1=u1*g1+v1*g2,b2=u2*g1+v2*g2,d0=v0*g3,d1=v1*g3,d2=v2*g3
    const p0=L*(f0*g1+h0*g2)-q*b0,p1=L*(f1*g1+h1*g2)-q*b1,p2=L*(f2*g1+h2*g2)-q*b2,r0=L*h0*g3-q*d0,r1=L*h1*g3-q*d1,r2=L*h2*g3-q*d2
    const n0=f1*h2-f2*h1,n1=f2*h0-f0*h2,n2=f0*h1-f1*h0
    const four=4*B*psi,six=6*q*psi,qf=4*q*psi,qt=2*q*psi,iso=2*L*psi,nn=-2*q*iJ*psi
    const i11=iso*(g1*g1+g2*g2),i12=iso*g2*g3,i22=iso*g3*g3,n11=nn*(b0*b0+b1*b1+b2*b2),n12=nn*(b0*d0+b1*d1+b2*d2),n22=nn*(d0*d0+d1*d1+d2*d2)
    X[0]=i11+n11*n0*n0+four*p0*p0+six*b0*b0;X[4]=i11+n11*n1*n1+four*p1*p1+six*b1*b1;X[8]=i11+n11*n2*n2+four*p2*p2+six*b2*b2
    X[1]=X[3]=n11*n0*n1+four*p0*p1+six*b0*b1;X[2]=X[6]=n11*n0*n2+four*p0*p2+six*b0*b2;X[5]=X[7]=n11*n1*n2+four*p1*p2+six*b1*b2
    Z[0]=i22+n22*n0*n0+four*r0*r0+six*d0*d0;Z[4]=i22+n22*n1*n1+four*r1*r1+six*d1*d1;Z[8]=i22+n22*n2*n2+four*r2*r2+six*d2*d2
    Z[1]=Z[3]=n22*n0*n1+four*r0*r1+six*d0*d1;Z[2]=Z[6]=n22*n0*n2+four*r0*r2+six*d0*d2;Z[5]=Z[7]=n22*n1*n2+four*r1*r2+six*d1*d2
    Y[0]=i12+n12*n0*n0+four*p0*r0+six*b0*d0;Y[4]=i12+n12*n1*n1+four*p1*r1+six*b1*d1;Y[8]=i12+n12*n2*n2+four*p2*r2+six*b2*d2
    const a01=n12*n0*n1,a02=n12*n0*n2,a12=n12*n1*n2
    Y[1]=a01+four*p0*r1+qf*b0*d1+qt*d0*b1;Y[3]=a01+four*p1*r0+qf*b1*d0+qt*d1*b0
    Y[2]=a02+four*p0*r2+qf*b0*d2+qt*d0*b2;Y[6]=a02+four*p2*r0+qf*b2*d0+qt*d2*b0
    Y[5]=a12+four*p1*r2+qf*b1*d2+qt*d1*b2;Y[7]=a12+four*p2*r1+qf*b2*d1+qt*d2*b1
   }else{
    const half=(c11+c22)/2,dif=(c11-c22)/2,rad=sqrt(dif*dif+c12*c12),s=L*(half+rad),root=1/sqrt(s),g=L*(1-root/s)
    // principal direction N in the plane of the triangle and M across it
    let n1=sqrt((1+dif/rad)/2),n2=sqrt((1-dif/rad)/2)
    if(c12<0)n2=-n2
    const a0=f0*n1+h0*n2,a1=f1*n1+h1*n2,a2=f2*n1+h2*n2,b0=h0*n1-f0*n2,b1=h1*n1-f1*n2,b2=h2*n1-f2*n2
    const bn=g1*n1+g2*n2,bm=g2*n1-g1*n2,cn=g3*n2,cm=g3*n1
    const one=psi*(4*B*g*g+6*L*L*root/(s*s)),two=psi*g/rad,iso=2*psi*g
    const p0=bn*b0+bm*a0,p1=bn*b1+bm*a1,p2=bn*b2+bm*a2,r0=cn*b0+cm*a0,r1=cn*b1+cm*a1,r2=cn*b2+cm*a2
    const k11=one*bn*bn,k12=one*bn*cn,k22=one*cn*cn
    X[0]=k11*a0*a0+two*p0*p0+iso*bn*bn;X[4]=k11*a1*a1+two*p1*p1+iso*bn*bn;X[8]=k11*a2*a2+two*p2*p2+iso*bn*bn
    X[1]=X[3]=k11*a0*a1+two*p0*p1;X[2]=X[6]=k11*a0*a2+two*p0*p2;X[5]=X[7]=k11*a1*a2+two*p1*p2
    Z[0]=k22*a0*a0+two*r0*r0+iso*cn*cn;Z[4]=k22*a1*a1+two*r1*r1+iso*cn*cn;Z[8]=k22*a2*a2+two*r2*r2+iso*cn*cn
    Z[1]=Z[3]=k22*a0*a1+two*r0*r1;Z[2]=Z[6]=k22*a0*a2+two*r0*r2;Z[5]=Z[7]=k22*a1*a2+two*r1*r2
    Y[0]=k12*a0*a0+two*p0*r0+iso*bn*cn;Y[4]=k12*a1*a1+two*p1*r1+iso*bn*cn;Y[8]=k12*a2*a2+two*p2*r2+iso*bn*cn
    Y[1]=k12*a0*a1+two*p0*r1;Y[3]=k12*a1*a0+two*p1*r0;Y[2]=k12*a0*a2+two*p0*r2;Y[6]=k12*a2*a0+two*p2*r0;Y[5]=k12*a1*a2+two*p1*r2;Y[7]=k12*a2*a1+two*p2*r1
   }
   const a=15*element[q3],b=15*element[q3+1],c=15*element[q3+2],ab=place[q3],bc=place[q3+1],ac=place[q3+2]
   for(let r=0;r<3;r++)for(let s=0;s<3;s++){
    const i=3*r+s,j=3*s+r,x=X[i],y=Y[i],yt=Y[j],z=Z[i]
    K[b+i]+=x;K[c+i]+=z;K[bc+i]+=y;K[ab+i]-=x+yt;K[ac+i]-=y+z;K[a+i]+=x+y+yt+z
   }
  }
 }
 /** Stiffness of the tissue below the skin.
  * @returns {undefined} adds to the matrix, times kappa taken (see beginStep)
  * @equation s 1 + (p' - s) n n^T + 2 ks c3/h^2 t t^T, s = ks (1 + c3 (t/h)^2)
  * @source second derivative of L3, L4, L5
  * @limits the pressing law starts with an endless curvature at a dent of 0.1 h, which costs a few extra steps there
  */
 floorStiffness(){
  const {strained:e,bed}=this,kappa=this.kappa*this.taken,{normal,count}=this.mesh,K=this.matrix.K,kt=this.tip?tipFactor(this.tip.width??2*this.tip.radius):1
  for(let n=0,a=0,k=0,m=0;n<count;n++,a+=3,k+=6,m+=45){
   const x=e[a],y=e[a+1],z=e[a+2],nx=normal[a],ny=normal[a+1],nz=normal[a+2],w=x*nx+y*ny+z*nz,ww=w*w,tt=x*x+y*y+z*z-ww,c=bed[k+1]
   const tx=x-w*nx,ty=y-w*ny,tz=z-w*nz,s=kappa*bed[k+2]*(1+c*tt),two=2*kappa*bed[k+2]*c
   let p=bed[k]
   if(w>0)p*=1+3*c*ww
   else{const over=-w*bed[k+5]-bed[k+4];if(over>0)p+=1.5*kt*bed[k+3]*sqrt(over)*bed[k+5]}
   const f=kappa*p-s
   K[m]+=s+f*nx*nx+two*tx*tx;K[m+4]+=s+f*ny*ny+two*ty*ty;K[m+8]+=s+f*nz*nz+two*tz*tz
   const xy=f*nx*ny+two*tx*ty,xz=f*nx*nz+two*tx*tz,yz=f*ny*nz+two*ty*tz
   K[m+1]+=xy;K[m+3]+=xy;K[m+2]+=xz;K[m+6]+=xz;K[m+5]+=yz;K[m+7]+=yz
  }
 }
 /** Sets the rigid necks of the locs that are simulated here. All start at rest.
  * @param {Array} list - middle of each neck, the bar that lies on the skin when there is one, the direction of the loc and the one straight out of the skin, [{origin: [x, y, z], bar, axis, out}], see `neckAt` [mm, none]
  * @returns {Array} bodies: {origin, shift, turn (w, x, y, z), force, moment, leash, twist, bow, spring} [mm, none, N, N mm]
  * @equation point of a body = origin + shift + turn(local)
  * @source PLAN.md section 5
  * @limits removes all ties, because they name bodies by number
  */
 setBodies(list){
  this.bodies=list.map(neckAt)
  this.setTies({uv:[],body:[],local:[],law:null})
  this.reserve()
  return this.bodies
 }
 /** Reserves the storage of the coupled system for the present number of bodies and the cap.
  * @returns {undefined} makes the arrays of the border, the core and the solver
  * @equation unknowns = 3 per node + 6 per body + 3 for the cap
  * @source none, bookkeeping
  * @limits none
  */
 reserve(){
  const n=this.mesh.count,m=6*this.bodies.length+(this.scalpCap?3:0),size=3*n+m
  this.extra=m;this.border=new Float64Array(3*n*m);this.answer=new Float64Array(3*n*m);this.core=new Float64Array(m*m);this.schur=new Float64Array(m*m)
  this.residual=new Float64Array(size);this.step=new Float64Array(size);this.r=new Float64Array(size);this.z=new Float64Array(size);this.p=new Float64Array(size);this.Kp=new Float64Array(size)
  this.first=new Float64Array(size);this.lastChange=new Float64Array(size);this.input=new Float64Array(16*this.bodies.length+3);this.inputChange=new Float64Array(16*this.bodies.length+3)
  this.small=new Float64Array(m);this.column=new Float64Array(3*n)
  this.answers=Array.from({length:m},(_,j)=>this.answer.subarray(3*n*j,3*n*(j+1)))
  this.block11=new Float64Array(9);this.block12=new Float64Array(9);this.block22=new Float64Array(9)
 }
 /** Ties hairs between the skin and the necks.
  * @param {object} ties - k hairs [see below]
  * @param {Array} ties.uv - 2k numbers, places of the roots on the scalp [rad]
  * @param {Array} ties.body - k numbers of the necks [none]
  * @param {Array} ties.local - 3k numbers, points measured from the origin of the neck [mm]
  * @param {Function} ties.law - law(extension, force, stiffness), fills force and stiffness of all hairs [mm to N and N/mm]
  * @param {(ArrayLike<number>|null)} ties.coils - k distances from the axis of the loc at which the hairs lie when they are wound round each other, see `coilsOf` in turn.js; null for hairs that always run straight [mm]
  * @returns {number} ties whose place lies outside the window; their skin end moves with the scalp only [none]
  * @equation extension = distance between the skin point and the body point; longer once the neck is wound, see `tieForces`
  * @source PLAN.md section 5; the law is bundle.law
  * @limits a hair root sits on the smooth scalp, up to 0.01 mm above the flat triangles in the fine part, so moments are off by that distance times the force
  */
 setTies({uv,body,local,law,coils=null}){
  const count=body.length,{nu,surface,find,reach}=this.mesh,p=[0,0,0]
  // Behind the hairs there is room for the skin points that a bar can touch.
  const room=this.barRoom=this.bodies.reduce((sum,{bar})=>sum+(bar?skinNumbers.barRoom:0),0),all=count+room
  this.tieCount=count;this.law=law;this.barCount=0
  this.tieCell=new Int32Array(all);this.tieWeight=new Float64Array(4*all);this.tieRest=new Float64Array(3*all);this.tieBody=new Int32Array(all);this.tieUV=Float64Array.from(uv);this.tieInside=new Uint8Array(all);this.tieLocal=new Float64Array(3*all)
  this.tieBody.set(body);this.tieLocal.set(local)
  this.tieArm=new Float64Array(3*all);this.tieGap=new Float64Array(3*all);this.tiePull=new Float64Array(3*all);this.tieSlide=new Float64Array(9*all);this.tieCoil=coils&&Float64Array.from(coils)
  this.tieExtension=new Float64Array(all);this.tieForce=new Float64Array(all);this.tieStiffness=new Float64Array(all);this.barLength=new Float64Array(room);this.barStiffness=new Float64Array(room)
  for(let i=0;i<this.touchedCount;i++)this.touchIndex[this.touched[i]]=-1
  this.touchedCount=0
  let outside=0,moved=0
  for(let k=0;k<count;k++){
   const u=reach?hold(uv[2*k],...reach.u):uv[2*k],v=reach?hold(uv[2*k+1],...reach.v):uv[2*k+1]
   if(abs(u-uv[2*k])+abs(v-uv[2*k+1])>1e-8)moved++
   this.tieUV[2*k]=u;this.tieUV[2*k+1]=v;find(u,v,this.spot);surface(u,v,p);this.tieRest.set(p,3*k)
   const cell=this.locate(this.spot[0],this.spot[1],this.tieWeight,4*k)
   if(cell<0){outside++;this.tieWeight.fill(0,4*k,4*k+4);this.tieCell[k]=nu+1}
   else{this.tieCell[k]=cell;this.tieInside[k]=1;for(const i of [cell,cell+1,cell+nu,cell+nu+1])this.touch(i)}
  }
  this.tieTouched=this.touchedCount
  this.report.tiesOutside=outside;this.report.tiesMoved=moved
  this.linkTies()
  return outside
 }
 /** Chooses the skin points that the bars of the necks can touch in the present pose.
  * The push goes along the direction of the resting skin, so it still works when a bar has been pushed through the skin.
  * @param {boolean} check - true: only when a bar has met a skin point that is not in the list yet [none]
  * @param {boolean} keep - true: what is missing is then added to the list, instead of choosing all points anew. A list that is laid anew after every balance can go to and fro between two choices without end [none]
  * @returns {boolean} true when the list has changed
  * @equation a skin point at the side distance w from the axis is met at the height sqrt(r^2 - w^2) - lap; lap = how far the bar was in the skin at rest
  * @source geometry of a round bar on a surface
  * @limits skin-bar
  */
 layBars(check=false,keep=false){
  const {bodies,tieCount:first,barRoom,tieCell,tieWeight,tieRest,tieBody,tieInside,tieLocal,tieSlide,barLength,barStiffness,slide,d}=this,{rest,normal,area,fixed,count,nu,nv}=this.mesh,near=skinNumbers.barMargin
  if(!barRoom)return false
  if(check){
   this.barMark??=new Uint8Array(count)
   this.barMark.fill(0)
   for(let k=first;k<first+this.barCount;k++)this.barMark[tieCell[k]]=1
  }
  const begin=check&&keep?first+this.barCount:first
  let k=begin
  for(let b=0;b<bodies.length;b++){
   const {bar,matrix:M,origin:o,shift:s}=bodies[b]
   if(!bar)continue
   const {from,to,radius,stiffness,lap=0}=bar,at=[0,1,2].map(r=>o[r]+s[r]+M[3*r]*from[0]+M[3*r+1]*from[1]+M[3*r+2]*from[2]),way=[0,1,2].map(r=>M[3*r]*(to[0]-from[0])+M[3*r+1]*(to[1]-from[1])+M[3*r+2]*(to[2]-from[2])),long=way[0]**2+way[1]**2+way[2]**2
   for(let n=0,a=0;n<count;n++,a+=3){
    const x=rest[a]+d[a]-at[0],y=rest[a+1]+d[a+1]-at[1],z=rest[a+2]+d[a+2]-at[2]
    if(x*x+y*y+z*z>(sqrt(long)+5*radius)**2||fixed[n]||n%nu===nu-1||n>=nu*(nv-1))continue
    const p=normal[a],q=normal[a+1],r=normal[a+2],up=x*p+y*q+z*r,rise=way[0]*p+way[1]*q+way[2]*r,flat=long-rise*rise
    // The place on the axis right above this skin point; for an upright bar its lower end.
    const t=flat>.01*long?min(1,max(0,(x*way[0]+y*way[1]+z*way[2]-up*rise)/flat)):rise>0?0:1
    const height=t*rise-up,wide=max(0,(x-t*way[0])**2+(y-t*way[1])**2+(z-t*way[2])**2-height*height) // not a limit: keeps rounding out of the root
    if(wide>=radius*radius)continue
    const meet=sqrt(radius*radius-wide)-lap
    if(check){
     if(height>=meet-.02||this.barMark[n])continue
     if(!keep)return this.layBars()
    }
    if(height>meet+near||k===first+barRoom)continue
    const i=k-first
    tieCell[k]=n;tieBody[k]=b;tieInside[k]=1;tieWeight[4*k]=1;tieWeight[4*k+1]=tieWeight[4*k+2]=tieWeight[4*k+3]=0
    for(let c=0;c<3;c++){tieRest[3*k+c]=rest[a+c];tieLocal[3*k+c]=from[c]+t*(to[c]-from[c])}
    for(let c=0;c<9;c++)tieSlide[9*k+c]=slide[9*n+c]
    barLength[i]=meet;barStiffness[i]=stiffness*area[n];k++
   }
  }
  this.barCount=check&&!keep?this.barCount:k-first
  return k>begin
 }
 /** Remembers how far the bars reach into the skin at rest. The drawn pose is a balance, so there they do not push.
  * @param {object[]} list - the necks as they lie at rest, {bar: {from, to, radius}, origin} each, see `neckAt` [mm]
  * @returns {undefined} sets lap of every bar
  * @equation lap = largest depth of a resting skin point in the bar
  * @source assumption: the drawn pose is at rest
  * @limits skin-bar
  */
 restBars(list=this.bodies){
  const {rest,normal,count}=this.mesh
  for(const {bar,origin} of list){
   if(!bar)continue
   const {from,to,radius}=bar,way=to.map((x,k)=>x-from[k]),long=way.reduce((sum,x)=>sum+x*x,0)
   let lap=0
   for(let n=0,a=0;n<count;n++,a+=3){
    const v=[0,1,2].map(k=>rest[a+k]-origin[k]-from[k]),m=normal.subarray(a,a+3),up=v[0]*m[0]+v[1]*m[1]+v[2]*m[2],rise=way[0]*m[0]+way[1]*m[1]+way[2]*m[2],flat=long-rise*rise
    const t=flat>.01*long?min(1,max(0,(v[0]*way[0]+v[1]*way[1]+v[2]*way[2]-up*rise)/flat)):rise>0?0:1,height=t*rise-up,wide=v.reduce((sum,x,k)=>sum+(x-t*way[k])**2,0)-height*height
    if(wide<radius*radius)lap=max(lap,sqrt(radius*radius-max(0,wide))-height) // not a limit: keeps rounding out of the root
   }
   bar.lap=lap
  }
 }
 /** Remembers that a node is held by something else than skin.
  * @param {number} n - node [none]
  * @returns {number} its row in the border [none]
  * @equation none, bookkeeping
  * @source none
  * @limits none
  */
 touch(n){
  let row=this.touchIndex[n]
  if(row<0){row=this.touchedCount++;this.touchIndex[n]=row;this.touched[row]=n}
  return row
 }
 /** Finds the cell and the four corner weights of a place in the window.
  * @param {number} p - first coordinate in the window's chart [rad]
  * @param {number} q - second coordinate in the window's chart [rad]
  * @param {Float64Array} weight - receives four weights: lower left, lower right, upper left, upper right [share]
  * @param {number} at - where to write them [none]
  * @returns {number} lower left node, or -1 outside the window [none]
  * @equation bilinear weights in the chart
  * @source none, geometry
  * @limits see limits: skin-tie-outside
  */
 locate(p,q,weight,at){
  const {us,vs,nu,nv}=this.mesh
  if(!(p>=us[0]&&p<=us[nu-1]&&q>=vs[0]&&q<=vs[nv-1]))return -1
  let i=0,j=0,high=nu-1
  while(high-i>1){const half=(i+high)>>1;if(us[half]<=p)i=half;else high=half}
  high=nv-1
  while(high-j>1){const half=(j+high)>>1;if(vs[half]<=q)j=half;else high=half}
  const x=(p-us[i])/(us[i+1]-us[i]),y=(q-vs[j])/(vs[j+1]-vs[j])
  weight[at]=(1-x)*(1-y);weight[at+1]=x*(1-y);weight[at+2]=(1-x)*y;weight[at+3]=x*y
  return j*nu+i
 }
 /** Slides the whole sheet with a cap, or holds it on the skull with null.
  * @param {object} cap - Cap of cap.js or null [none]
  * @returns {undefined}
  * @equation slide of a node = S omega
  * @source PLAN.md L6
  * @limits none
  */
 set cap(cap){
  this.scalpCap=cap
  const {nodeU,nodeV,count}=this.mesh
  if(cap)for(let n=0;n<count;n++)cap.matrixAt(nodeU[n],nodeV[n],this.slide,9*n)
  else this.slide.fill(0)
  this.linkTies();this.reserve()
 }
 /** The sliding scalp under this window.
  * @returns {object} Cap or null [none]
  * @equation none, bookkeeping
  * @source PLAN.md section 5
  * @limits none
  */
 get cap(){return this.scalpCap}
 /** Gives every tie the slide of its skin point.
  * @returns {undefined} fills tieSlide
  * @equation S_tie = sum(weight S_node)
  * @source none, same interpolation as shift()
  * @limits a tie outside the window follows the cap at its own place
  */
 linkTies(){
  const {tieSlide,tieWeight,tieCell,tieUV,tieInside,slide,tieCount,scalpCap}=this,nu=this.mesh.nu
  tieSlide.fill(0)
  for(let k=0;k<tieCount;k++){
   if(!tieInside[k]){if(scalpCap)scalpCap.matrixAt(tieUV[2*k],tieUV[2*k+1],tieSlide,9*k);continue}
   for(let c=0;c<4;c++){
    const w=tieWeight[4*k+c],n=9*(tieCell[k]+(c&1)+(c>>1)*nu)
    for(let i=0;i<9;i++)tieSlide[9*k+i]+=w*slide[n+i]
   }
  }
 }
 /** Moves every skin point and body to the present unknowns.
  * @returns {undefined} fills d and the body matrices
  * @equation d = e + S omega; matrix from the unit quaternion
  * @source none, geometry
  * @limits none
  */
 pose(){
  const {d,e,slide,scalpCap}=this
  if(scalpCap){
   const x=scalpCap.turn[0],y=scalpCap.turn[1],z=scalpCap.turn[2]
   for(let a=0,s=0;a<d.length;a+=3,s+=9){
    d[a]=e[a]+slide[s]*x+slide[s+1]*y+slide[s+2]*z
    d[a+1]=e[a+1]+slide[s+3]*x+slide[s+4]*y+slide[s+5]*z
    d[a+2]=e[a+2]+slide[s+6]*x+slide[s+7]*y+slide[s+8]*z
   }
  }else d.set(e)
  this.turnBodies()
 }
 /** Works out the poses of the necks from their turns.
  * @returns {undefined} fills matrix, lay, wind and tied of every body: its rotation, its lean and winding, the part of the winding in which its hairs lie round each other (see `coiled` in turn.js), and the rotation without that part, which the straight part of its hairs follows
  * @equation matrix = rotation matrix of the unit quaternion; tied = matrix x rotation about the axis of the loc at rest by minus the wound part
  * @source geometry; turn.js
  * @limits turn-coil
  */
 turnBodies(){
  for(const body of this.bodies){
   const {turn:q,matrix:M,lay,wind,coil:R}=body,w=q[0],x=q[1],y=q[2],z=q[3]
   M[0]=1-2*(y*y+z*z);M[1]=2*(x*y-w*z);M[2]=2*(x*z+w*y);M[3]=2*(x*y+w*z);M[4]=1-2*(x*x+z*z);M[5]=2*(y*z-w*x);M[6]=2*(x*z-w*y);M[7]=2*(y*z+w*x);M[8]=1-2*(x*x+y*y)
   lay.read(q);body.tied=M
   if(!this.tieCoil||!coiled(lay.wound,wind)[0])continue
   const [a,b,c]=lay.axis,angle=lay.wound>0?wind[0]:-wind[0],k=cos(angle),s=sin(angle),u=1-k
   const B=[k+u*a*a,u*a*b+s*c,u*a*c-s*b,u*a*b-s*c,k+u*b*b,u*b*c+s*a,u*a*c+s*b,u*b*c-s*a,k+u*c*c]
   for(let r=0;r<9;r+=3)for(let i=0;i<3;i++)R[r+i]=M[r]*B[i]+M[r+1]*B[3+i]+M[r+2]*B[6+i]
   body.tied=R
  }
 }
 /** Distances between the skin points and the body points of all ties.
  * @param {(Float64Array|null)} skin - movement of the skin under every tie, 3 per tie, when it is not the present one [mm]
  * @param {number} all - how many ties, the hairs first and then the points of the bars [none]
  * @returns {undefined} fills tieArm, tieGap and tieExtension
  * @equation gap = body point - skin point; extension = |gap|, or `woundLength` of it on a wound neck
  * @source geometry; turn.js
  * @limits turn-coil
  */
 spans(skin=null,all=this.tieCount+this.barCount){
  const {tieCount,tieCell,tieWeight,tieRest,tieBody,tieLocal,tieArm,tieGap,tieCoil,tieExtension,tieInside,tieSlide,d,bodies,scalpCap}=this,row=3*this.mesh.nu
  for(let k=0,k3=0;k<all;k++,k3+=3){
   const c=3*tieCell[k],u=c+row,w0=tieWeight[4*k],w1=tieWeight[4*k+1],w2=tieWeight[4*k+2],w3=tieWeight[4*k+3],body=bodies[tieBody[k]],hair=k<tieCount,M=hair?body.tied:body.matrix,o=body.origin,s=body.shift
   const lx=tieLocal[k3],ly=tieLocal[k3+1],lz=tieLocal[k3+2],rx=M[0]*lx+M[1]*ly+M[2]*lz,ry=M[3]*lx+M[4]*ly+M[5]*lz,rz=M[6]*lx+M[7]*ly+M[8]*lz
   let x=o[0]+s[0]+rx-tieRest[k3],y=o[1]+s[1]+ry-tieRest[k3+1],z=o[2]+s[2]+rz-tieRest[k3+2]
   if(skin){x-=skin[k3];y-=skin[k3+1];z-=skin[k3+2]}
   else{x-=w0*d[c]+w1*d[c+3]+w2*d[u]+w3*d[u+3];y-=w0*d[c+1]+w1*d[c+4]+w2*d[u+1]+w3*d[u+4];z-=w0*d[c+2]+w1*d[c+5]+w2*d[u+2]+w3*d[u+5]}
   if(!skin&&scalpCap&&!tieInside[k]){
    const t=scalpCap.turn,i=9*k
    x-=tieSlide[i]*t[0]+tieSlide[i+1]*t[1]+tieSlide[i+2]*t[2];y-=tieSlide[i+3]*t[0]+tieSlide[i+4]*t[1]+tieSlide[i+5]*t[2];z-=tieSlide[i+6]*t[0]+tieSlide[i+7]*t[1]+tieSlide[i+8]*t[2]
   }
   tieArm[k3]=rx;tieArm[k3+1]=ry;tieArm[k3+2]=rz;tieGap[k3]=x;tieGap[k3+1]=y;tieGap[k3+2]=z;tieExtension[k]=hair&&body.wind[0]?woundLength(x,y,z,body.lay.way,tieCoil[k]*body.wind[0]):sqrt(x*x+y*y+z*z)
  }
 }
 /** Forces of the hairs on skin and necks.
  * @param {(Float64Array|null)} skin - movement of the skin under every tie, 3 per tie, when it is not the present one; the skin then gets no force [mm]
  * @returns {undefined} adds to outer and to the residual of the bodies, fills tiePull (pull on the skin, 3 per tie) and pass of every body (the part of the turning load that goes from hair to hair, see skin-wound)
  * @equation force = F(extension) along the line from the skin point to the body point, equal and opposite at both ends. Hairs of a wound neck: extension = `woundLength` of the straight way g = gap under `tied`, pull on the skin f = F dL/dg, moment on the neck = -(G + E + h m), G = sum r x f, E = sum F dL/d(turn of the way), h = s v' W - v' (way . G), W = sum F dL/d(far) coil, v = wound part, v' its slope, s = sign of the winding, m = `mine` of turn.js; pass = -h m
  * @source PLAN.md L8 to L10 through the law; turn.js, all pushes are slopes of the same energy
  * @limits a tie of no length has no direction and is treated as a plain spring; turn-coil, turn-rub
  */
 tieForces(skin=null){
  const {tieCount,tieCell,tieWeight,tieBody,tieArm,tieGap,tiePull,tieCoil,tieExtension,tieForce,tieStiffness,tieInside,tieSlide,d,outer,bodies,residual,arm,scalpCap,farPull}=this,{slopes}=this.kernel,row=3*this.mesh.nu,base=d.length,capAt=base+6*bodies.length,all=tieCount+this.barCount
  farPull.fill(0);this.report.barN=0
  for(const {knot,pass} of bodies){knot.fill(0);pass.fill(0)}
  if(!all)return
  this.spans(skin)
  if(tieCount)this.law(tieExtension,tieForce,tieStiffness)
  // A bar pushes as soon as it is lower over a skin point than its own radius, along the direction of the resting skin.
  const {normal}=this.mesh,{barFuzz:soft}=skinNumbers
  for(let k=tieCount,i=0;k<all;k++,i++){
   const a=3*tieCell[k],k3=3*k,over=this.barLength[i]-tieGap[k3]*normal[a]-tieGap[k3+1]*normal[a+1]-tieGap[k3+2]*normal[a+2],K=this.barStiffness[i]
   tieGap[k3]=normal[a];tieGap[k3+1]=normal[a+1];tieGap[k3+2]=normal[a+2];tieExtension[k]=1
   tieForce[k]=over>0?-K*over*over/(over+soft):0;tieStiffness[k]=over>0?K*over*(over+2*soft)/(over+soft)**2:0;this.report.barN-=tieForce[k]
  }
  for(let k=0,k3=0;k<all;k++,k3+=3){
   const length=tieExtension[k],ratio=length>1e-9?tieForce[k]/length:tieStiffness[k]
   if(ratio===0){tiePull[k3]=tiePull[k3+1]=tiePull[k3+2]=0;continue}
   const c=3*tieCell[k],u=c+row,w0=tieWeight[4*k],w1=tieWeight[4*k+1],w2=tieWeight[4*k+2],w3=tieWeight[4*k+3],rx=tieArm[k3],ry=tieArm[k3+1],rz=tieArm[k3+2],{wind,lay,knot}=bodies[tieBody[k]]
   let x=ratio*tieGap[k3],y=ratio*tieGap[k3+1],z=ratio*tieGap[k3+2]
   if(k<tieCount&&wind[0]){
    const T=tieForce[k]
    woundPull(tieGap[k3],tieGap[k3+1],tieGap[k3+2],lay.way,tieCoil[k]*wind[0],length,slopes)
    x=T*slopes[0];y=T*slopes[1];z=T*slopes[2]
    knot[0]+=T*slopes[3];knot[1]+=T*slopes[4];knot[2]+=T*slopes[5];knot[3]+=T*slopes[6]*tieCoil[k]
    knot[4]+=ry*z-rz*y;knot[5]+=rz*x-rx*z;knot[6]+=rx*y-ry*x
   }
   tiePull[k3]=x;tiePull[k3+1]=y;tiePull[k3+2]=z
   if(!skin){
    outer[c]+=w0*x;outer[c+1]+=w0*y;outer[c+2]+=w0*z;outer[c+3]+=w1*x;outer[c+4]+=w1*y;outer[c+5]+=w1*z
    outer[u]+=w2*x;outer[u+1]+=w2*y;outer[u+2]+=w2*z;outer[u+3]+=w3*x;outer[u+4]+=w3*y;outer[u+5]+=w3*z
   }
   const b=base+6*tieBody[k]
   residual[b]-=x;residual[b+1]-=y;residual[b+2]-=z
   residual[b+3]-=(ry*z-rz*y)/arm;residual[b+4]-=(rz*x-rx*z)/arm;residual[b+5]-=(rx*y-ry*x)/arm
   if(tieInside[k]||skin)continue
   farPull[0]+=x;farPull[1]+=y;farPull[2]+=z
   if(scalpCap)for(let j=0,i=9*k;j<3;j++)residual[capAt+j]+=(tieSlide[i+j]*x+tieSlide[i+3+j]*y+tieSlide[i+6+j]*z)/scalpCap.arm
  }
  // What wound hairs put on their neck beyond the moment of their pulls.
  for(let i=0,b=base;i<bodies.length;i++,b+=6){
   const {wind,lay,knot,pass}=bodies[i]
   if(!wind[0])continue
   const {way:e,mine:m,wound}=lay,hold=wind[1]*((wound>0?knot[3]:-knot[3])-e[0]*knot[4]-e[1]*knot[5]-e[2]*knot[6])
   for(let c=0;c<3;c++){pass[c]=-hold*m[c];residual[b+3+c]+=(pass[c]-knot[c])/arm}
  }
 }
 /** Forces on the necks that do not come from the pull of hairs: dead loads, the leash to the hand, the twist, the bow of the loc and the spring of standing roots.
  * @returns {undefined} adds to the residual of the bodies, sets leashN and leashSlipMm of the report
  * @equation leash tension = min(maxN, k max(0, distance - length)), or its law at distance - length, see `Taut` in grip.js; twist moment = k (angle - winding); bow moment = -k (turn left over against the asked turn); spring force = -S (movement - at)
  * @source PLAN.md L13, 07-H20 for the grip; winding: turn.js
  * @limits skin-leash
  */
 bodyForces(){
  const {bodies,residual,arm,report}=this
  report.leashN=0;report.leashSlipMm=0
  for(let i=0,b=this.d.length;i<bodies.length;i++,b+=6){
   const body=bodies[i],M=body.matrix
   for(let k=0;k<3;k++){residual[b+k]+=body.force[k];if(!body.spring)residual[b+3+k]+=body.moment[k]/arm}
   const leash=body.leash,pull=body.pull
   pull[0]=pull[1]=pull[2]=0
   if(leash){
    const l=leash.local,rx=M[0]*l[0]+M[1]*l[1]+M[2]*l[2],ry=M[3]*l[0]+M[4]*l[1]+M[5]*l[2],rz=M[6]*l[0]+M[7]*l[1]+M[8]*l[2]
    const x=leash.point[0]-body.origin[0]-body.shift[0]-rx,y=leash.point[1]-body.origin[1]-body.shift[1]-ry,z=leash.point[2]-body.origin[2]-body.shift[2]-rz
    const long=sqrt(x*x+y*y+z*z),{law=null}=leash,over=long-leash.length,free=law?law.pull(over):leash.stiffness*max(0,over),most=leash.maxN??Infinity,tension=min(most,free)
    body.leashHard=law?law.slope:leash.stiffness
    if(tension>0){
     const f=tension/long
     body.leashNow=long
     pull[0]=f*x;pull[1]=f*y;pull[2]=f*z
     residual[b]+=pull[0];residual[b+1]+=pull[1];residual[b+2]+=pull[2]
     residual[b+3]+=(ry*pull[2]-rz*pull[1])/arm;residual[b+4]+=(rz*pull[0]-rx*pull[2])/arm;residual[b+5]+=(rx*pull[1]-ry*pull[0])/arm
     report.leashN=max(report.leashN,tension)
     if(free>most&&!law)report.leashSlipMm=max(report.leashSlipMm,(free-most)/leash.stiffness)
    }
   }
   if(body.twist){
    const push=this.twistMoment(body)
    for(let k=0;k<3;k++)residual[b+3+k]+=push*body.lay.mine[k]/arm
   }
   if(body.bow){
    const left=this.bent(body),k=body.bow.stiffness/arm
    residual[b+3]-=k*left[0];residual[b+4]-=k*left[1];residual[b+5]-=k*left[2]
   }
   if(body.spring){
    const push=this.springPush(body),load=this.momentOn(body)
    for(let r=0;r<6;r++)residual[b+r]+=r<3?push[r]:(push[r]+load[r-3])/arm
   }
  }
 }
 /** Movement of a body against the place that its spring holds on to.
  * @param {object} body - one of bodies in its pose, with a spring {matrix, at, bias, prop}: stiffness, place that it holds on to, constant push on top, and a prop {stiffness, turn} or nothing, see `leaned` [N/mm, N, N mm; mm, rad; N, N mm; N mm/rad, none]
  * @param {ArrayLike<number>} body.shift - movement of its middle [mm]
  * @param {Turn} body.lay - its turn as lean and winding, see turn.js [rad]
  * @param {ArrayLike<number>} body.spring.at - place that its spring holds on to, three shifts and three numbers as in `at` of turn.js [mm, rad]
  * @returns {Float64Array} three shifts and three numbers for lean and winding, the turn itself as long as it is small, the same list every time [mm, rad]
  * @equation moved = (shift, `at` of turn.js) - at
  * @source turn.js
  * @limits skin-spring
  */
 sprung({shift,lay,spring:{at}}){
  const out=this.springMove
  for(let k=0;k<3;k++){out[k]=shift[k]-at[k];out[3+k]=lay.at[k]-at[3+k]}
  return out
 }
 /** Turn of a body away from the pose in which the prop of its spring is free of load.
  * @param {object} body - one of bodies, with a spring that has a prop [none]
  * @param {number[]} body.turn - turn of the body as a quaternion, real part first [none]
  * @param {ArrayLike<number>} body.spring.prop.turn - the pose in which the prop is free, as a unit quaternion w, x, y, z [none]
  * @returns {Float64Array} unit quaternion w, x, y, z, the same list every time [none]
  * @equation q conj(q free)
  * @source none, geometry of rotations
  * @limits none
  */
 leaned({turn:[a,b,c,d],spring:{prop:{turn:[w,x,y,z]}}}){
  const out=this.lean4
  out[0]=a*w+b*x+c*y+d*z;out[1]=b*w-a*x-c*z+d*y;out[2]=c*w-a*y-d*x+b*z;out[3]=d*w-a*z-b*y+c*x
  return out
 }
 /** Push of the spring on a body. It is the slope of one energy, so that a body on it can come to rest from every side, also when it has tipped far over.
  * @param {object} body - one of bodies in its pose, with a spring [none]
  * @returns {Float64Array} three forces and three moments, body.springForce [N, N mm]
  * @equation energy = m^T S m / 2 - h . (shift, place) + k (1 - cos a), with m = `sprung`, place = `at` of turn.js, h = the constant push `bias` of the spring, k = stiffness of the prop, a = angle of `leaned`, 2 k from half a turn on; force = h - S m, first three; moment = map^T (h - S m), last three, map = slope of the place by a small turn, - k sin(a) axis; k sin(a) axis = 2 k w (x, y, z) of `leaned`, nothing for w < 0
  * @source slope of an energy; turn.js; prop: `hang` in bundle.js
  * @limits skin-spring, bundle-prop
  */
 springPush(body){
  const {spring:{matrix,bias=nothing,prop=null},lay,springForce:push}=body,moved=this.sprung(body),load=this.turnLoad
  for(let r=0;r<6;r++){push[r]=bias[r];for(let k=0;k<6;k++)push[r]-=matrix[6*r+k]*moved[k]}
  for(let k=0;k<3;k++)load[k]=push[3+k]
  lay.moment(load,load)
  for(let k=0;k<3;k++)push[3+k]=load[k]
  if(prop){const l=this.leaned(body),k=2*prop.stiffness*max(0,l[0]);push[3]-=k*l[1];push[4]-=k*l[2];push[5]-=k*l[3]}
  return push
 }
 /** Takes up the turning load of a body that stands on a spring. A moment that kept its direction while the body turns would have no energy: the balance could be missed from every side. So the load pushes on lean and winding instead, and in the pose in which it was given it is the asked moment.
  * @param {object} body - one of bodies
  * @param {number[]} body.moment - turning load that was asked for [N mm]
  * @param {number[]} body.turn - turn of the body as a quaternion, real part first [none]
  * @param {Float64Array} body.borne - receives the load on lean and winding [N mm]
  * @param {boolean} body.steady - true for a load that belongs to the resting pose [none]
  * @param {object} body.lay - lean and winding of the body, see turn.js [none]
  * @returns {undefined} fills body.borne
  * @equation borne = moment for a load of the resting pose (`steady`), otherwise map^-T moment, map = slope of `at` of turn.js by a small turn
  * @source turn.js
  * @limits skin-moment
  */
 bear({moment,turn,borne,steady,lay}){
  if(steady)borne.set(moment)
  else lay.read(turn).load(moment,borne)
 }
 /** Turning load of a body in its pose now.
  * @param {object} body - one of bodies in its pose, with a spring
  * @param {Float64Array} body.borne - its load on lean and winding, see `bear` [N mm]
  * @param {object} body.lay - its lean and winding, see turn.js [none]
  * @returns {Float64Array} moment about the middle of the neck, the same list every time [N mm]
  * @equation map^T borne, map as in `bear`
  * @source see `bear`
  * @limits skin-moment
  */
 momentOn({borne,lay}){return lay.moment(borne,this.turnLoad)}
 /** Stiffness of the spring on a body.
  * @param {object} body - one of bodies in its pose, with a spring [none]
  * @param {number} b - its first row in the core [none]
  * @param {boolean} careful - true leaves out the part that can be negative [none]
  * @returns {undefined} adds to core
  * @equation B^T S B with B = (1, map), and for the turns `bend` of turn.js under w = last three of S m - h - load, load = `borne`; prop: k (w^2 1 - v v^T), (w, v) = `leaned`, negative along v when it leans by more than a quarter turn, nothing from half a turn on
  * @source derivative of `springPush`
  * @limits see limits: skin-spring
  */
 springStiffness(body,b,careful){
  const {core,extra:m,arm}=this,{matrix:S,bias=nothing,prop=null}=body.spring,{lay}=body,moved=this.sprung(body),J=lay.map,B=this.springWay,H=this.springPart
  // B = (1, map) as a 6 x 6 matrix, H = S B
  B.fill(0);B[0]=B[7]=B[14]=1
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)B[6*(3+r)+3+c]=J[3*r+c]
  for(let r=0;r<6;r++)for(let c=0;c<6;c++){let sum=0;for(let k=0;k<6;k++)sum+=(S[6*r+k]+S[6*k+r])/2*B[6*k+c];H[6*r+c]=sum}
  for(let r=0;r<6;r++)for(let c=0;c<6;c++){let sum=0;for(let k=0;k<6;k++)sum+=B[6*k+r]*H[6*k+c];core[(b+r)*m+b+c]+=sum/((r<3?1:arm)*(c<3?1:arm))}
  if(prop){
   const l=this.leaned(body),k=l[0]>0?prop.stiffness/(arm*arm):0,w=l[0]*l[0],v=1-w,less=careful&&v>w?w/v:1
   for(let r=0;r<3;r++)for(let c=0;c<3;c++)core[(b+3+r)*m+b+3+c]+=k*((r===c?w:0)-less*l[1+r]*l[1+c])
  }
  if(careful)return
  const load=this.turnLoad,T=this.kernel.T
  for(let r=0;r<3;r++){load[r]=-bias[3+r]-body.borne[r];for(let k=0;k<6;k++)load[r]+=S[6*(3+r)+k]*moved[k]}
  lay.bend(load,T)
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)core[(b+3+r)*m+b+3+c]+=T[3*r+c]/(arm*arm)
 }
 /** Turn that is left over between a neck and the turn that the loc beyond it asks for.
  * @param {object} body - one of bodies, with a bow {stiffness, turn} [N mm/rad, none]
  * @returns {Float64Array} axis times angle, the same list every time [rad]
  * @equation left over = q conj(q asked), written as axis times angle
  * @source none, geometry of rotations
  * @limits undefined when the two are half a turn apart
  */
 bent(body){
  const [a,b,c,d]=body.turn,[w,x,y,z]=body.bow.turn,out=this.bowLeft
  // body.turn times the reverse of the asked turn
  const p=a*w+b*x+c*y+d*z,q=b*w-a*x-c*z+d*y,r=c*w-a*y-d*x+b*z,s=d*w-a*z-b*y+c*x,size=sqrt(q*q+r*r+s*s),scale=size>1e-12?2*atan2(p<0?-size:size,abs(p))/size:2 // not a limit: a turn of no size has no axis
  out[0]=scale*q;out[1]=scale*r;out[2]=scale*s
  return out
 }
 /** Moment with which a hand turns a loc about itself.
  * @param {object} body - one of bodies in its pose, with a twist of a hand on it [none]
  * @param {number} body.twist.angle - winding that the hand asks for [rad]
  * @param {number} body.twist.stiffness - how firmly the hand holds on to it [N mm/rad]
  * @param {Turn} body.lay - its turn as lean and winding, see turn.js [rad]
  * @returns {number} moment [N mm]; `mine` of its lean and winding holds the direction in which it acts
  * @equation stiffness (angle - winding)
  * @source turn.js
  * @limits turn-count
  */
 twistMoment({twist:{angle,stiffness},lay}){return stiffness*(angle-lay.wound)}
 /** Works out, once per step, which nodes lie under the tip, and which way the tool points.
  * A node counts once it is under the tip. The change is spread over a third of a cell, so that the force does not jump while a tip moves.
  * @returns {undefined} fills cover (share of the pad that acts on the node's area) and tipAxis
  * @equation cover = min(1, max(0, 0.8 + 3 (R - rho) / sqrt(A)))
  * @source none, numerical choice: smallest mean error against the glued discs of the reference solver over ten places on the grid
  * @limits see limits: skin-tip-cover, skin-tip-shape. Uses the place predicted at the start of the step (skin that gripped moves with the tip)
  */
 coverSkin(){
  const {tip,cover,d,tipAxis,tipBefore,report}=this,{rest,normal,area,count}=this.mesh
  if(!tip){cover.fill(0);return}
  // the tip as the predicted skin sees it: moved back by the part of its path that the skin rides along
  const ride=this.tipKnown?1-report.tipSlipShare:0
  const px=tip.point[0]-ride*(tip.point[0]-tipBefore[0]),py=tip.point[1]-ride*(tip.point[1]-tipBefore[1]),pz=tip.point[2]-ride*(tip.point[2]-tipBefore[2])
  let near=0,best=Infinity
  for(let n=0,a=0;n<count;n++,a+=3){
   const far=(rest[a]+d[a]-px)**2+(rest[a+1]+d[a+1]-py)**2+(rest[a+2]+d[a+2]-pz)**2
   if(far<best){best=far;near=a}
  }
  const size=1/sqrt(tip.axis[0]**2+tip.axis[1]**2+tip.axis[2]**2),side=tip.axis[0]*normal[near]+tip.axis[1]*normal[near+1]+tip.axis[2]*normal[near+2]<0?-size:size
  const ax=tipAxis[0]=side*tip.axis[0],ay=tipAxis[1]=side*tip.axis[1],az=tipAxis[2]=side*tip.axis[2]
  for(let n=0,a=0;n<count;n++,a+=3){
   const x=rest[a]+d[a]-px,y=rest[a+1]+d[a+1]-py,z=rest[a+2]+d[a+2]-pz,h=x*ax+y*ay+z*az,rho=sqrt(max(0,x*x+y*y+z*z-h*h))
   cover[n]=min(1,max(0,.8+3*(tip.radius-rho)/sqrt(area[n])))
  }
 }
 /** Push and friction between a tip and the skin.
  * @returns {undefined} adds to outer, fills contact and the tip numbers of the report
  * @equation push = k A depth along the tip's own normal; friction = -ks s, at most mu hold; s = shift of the skin along the tip since it touched, ks = 2/3 k A
  * @source unilateral contact and Coulomb friction (established); friction numbers 09-D32, 09-D33 (assumption); pad stiffness is given by the caller
  * @limits depth is the squash of the pad: a harder tip sinks in less, never zero. A node grips at the start value until it slips, then at the moving value until it rests again
  */
 tipForces(){
  const {tip,cover,d,outer,contact,grip,before,atLimit,touching,tipBefore,tipAxis,hold,report}=this,{rest,area,count,fixed}=this.mesh,force=report.tipForce
  force[0]=force[1]=force[2]=0;this.touchCount=0;report.tipSquashMm=0;report.tipSlipShare=0
  if(!tip)return
  const px=tip.point[0],py=tip.point[1],pz=tip.point[2],mx=this.tipKnown?px-tipBefore[0]:0,my=this.tipKnown?py-tipBefore[1]:0,mz=this.tipKnown?pz-tipBefore[2]:0
  const ax=tipAxis[0],ay=tipAxis[1],az=tipAxis[2],R=tip.radius,bend=tip.round===true?R:min(tip.round||0,R),flat=R-bend
  let push=0,slip=0,squash=0
  for(let n=0,a=0;n<count;n++,a+=3){
   if(!cover[n]||fixed[n])continue
   const x=rest[a]+d[a]-px,y=rest[a+1]+d[a+1]-py,z=rest[a+2]+d[a+2]-pz,h=x*ax+y*ay+z*az
   if(h<=0&&!hold[n])continue
   const lx=x-h*ax,ly=y-h*ay,lz=z-h*az,rho=sqrt(lx*lx+ly*ly+lz*lz),t=rho-flat
   let depth=h,nx=ax,ny=ay,nz=az,around=0,along=0,ex=0,ey=0,ez=0
   if(h>0&&bend>0&&t>0){
    // rounded edge below its centre line, straight side of the tool above it
    const rise=max(0,bend-h),long=sqrt(t*t+rise*rise),u=rise/long,v=t/long/rho
    depth=bend-long;nx=u*ax-v*lx;ny=u*ay-v*ly;nz=u*az-v*lz
    around=v;along=rise>0?1/long:0;ex=t/long*ax+u/rho*lx;ey=t/long*ay+u/rho*ly;ez=t/long*az+u/rho*lz
   }
   // A node that just left the tip keeps its friction until the next regrip, else the force would jump inside a step.
   if(depth<=0&&!hold[n])continue
   const whole=tip.stiffness*area[n]*cover[n],kA=depth>0?whole:0,ks=skinNumbers.padShear*whole,N=kA*depth,c=24*this.touchCount
   touching[this.touchCount++]=n
   contact[c]=nx;contact[c+1]=ny;contact[c+2]=nz;contact[c+3]=kA;contact[c+10]=ks;contact[c+11]=N
   contact[c+12]=grip[a]+d[a]-before[a]-mx;contact[c+13]=grip[a+1]+d[a+1]-before[a+1]-my;contact[c+14]=grip[a+2]+d[a+2]-before[a+2]-mz
   contact[c+15]=N*along;contact[c+16]=ex;contact[c+17]=ey;contact[c+18]=ez;contact[c+19]=N*around
   this.drag(c,n)
   const rate=contact[c+7],fx=-N*nx-rate*contact[c+4],fy=-N*ny-rate*contact[c+5],fz=-N*nz-rate*contact[c+6]
   outer[a]+=fx;outer[a+1]+=fy;outer[a+2]+=fz
   force[0]-=fx;force[1]-=fy;force[2]-=fz
   push+=N;if(atLimit[n])slip+=N
   squash=max(squash,depth)
  }
  report.tipSquashMm=squash;report.tipSlipShare=push>0?slip/push:0
 }
 /** Friction of one node: a spring along the tip until the grip is used up.
  * @param {number} c - place of the node's contact record [none]
  * @param {number} n - node [none]
  * @returns {undefined} fills shift along the tip, rate and slip numbers of the record
  * @equation friction = -min(ks, mu push / |s|) s, s = shift since touching without its part along the direction of the push
  * @source Coulomb friction with an elastic start (established)
  * @limits push and its direction are those of the last regrip
  */
 drag(c,n){
  const {contact,lean,sliding,atLimit,hold,tip}=this,a=3*n,p=lean[a],q=lean[a+1],r=lean[a+2],x=contact[c+12],y=contact[c+13],z=contact[c+14],ks=contact[c+10]
  const off=x*p+y*q+z*r,sx=x-off*p,sy=y-off*q,sz=z-off*r,long=sqrt(sx*sx+sy*sy+sz*sz),most=(sliding[n]?tip.friction:tip.frictionStart)*hold[n],over=ks*long>most,rate=over?most/long:ks
  contact[c+4]=sx;contact[c+5]=sy;contact[c+6]=sz;contact[c+7]=rate;contact[c+8]=over?1/(long*long):0;contact[c+9]=rate/ks
  atLimit[n]=over&&hold[n]>0?1:0
 }
 /** Gives friction the push of the present shape. During a step the push behind friction is held, so that the step has a true energy to lower.
  * @param {number} mix - share of the way from the held push to the push of now [share]
  * @returns {number} change of the sum of left-over forces [N]
  * @equation friction = -min(ks, mu push / |s|) s
  * @source fixed-point treatment of Coulomb friction (established)
  * @limits see limits: skin-friction-fit
  */
 regrip(mix=1){
  const {tip,contact,touching,touchCount,hold,lean,outer,residual,atLimit,slide,scalpCap,report}=this,force=report.tipForce
  if(!tip)return 0
  for(let i=0;i<touchCount;i++)contact[24*i+20]=hold[touching[i]]
  hold.fill(0)
  let change=0,push=0,slip=0,cx=0,cy=0,cz=0
  for(let i=0,c=0;i<touchCount;i++,c+=24){
   const n=touching[i],a=3*n,rate=contact[c+7],x=rate*contact[c+4],y=rate*contact[c+5],z=rate*contact[c+6]
   hold[n]=mix*contact[c+11]+(1-mix)*contact[c+20];lean[a]=contact[c];lean[a+1]=contact[c+1];lean[a+2]=contact[c+2]
   this.drag(c,n)
   push+=contact[c+11];if(atLimit[n])slip+=contact[c+11]
   const now=contact[c+7],fx=x-now*contact[c+4],fy=y-now*contact[c+5],fz=z-now*contact[c+6],was=sqrt(residual[a]**2+residual[a+1]**2+residual[a+2]**2)
   outer[a]+=fx;outer[a+1]+=fy;outer[a+2]+=fz;residual[a]+=fx;residual[a+1]+=fy;residual[a+2]+=fz
   force[0]-=fx;force[1]-=fy;force[2]-=fz
   change+=sqrt(residual[a]**2+residual[a+1]**2+residual[a+2]**2)-was
   if(scalpCap){const s=9*n;cx+=slide[s]*fx+slide[s+3]*fy+slide[s+6]*fz;cy+=slide[s+1]*fx+slide[s+4]*fy+slide[s+7]*fz;cz+=slide[s+2]*fx+slide[s+5]*fy+slide[s+8]*fz}
  }
  report.tipSlipShare=push>0?slip/push:0
  if(scalpCap){
   const b=3*this.mesh.count+6*this.bodies.length,arm=scalpCap.arm,was=sqrt(residual[b]**2+residual[b+1]**2+residual[b+2]**2)
   residual[b]+=cx/arm;residual[b+1]+=cy/arm;residual[b+2]+=cz/arm
   change+=sqrt(residual[b]**2+residual[b+1]**2+residual[b+2]**2)-was
  }
  return change
 }
 /** How far the push that friction was worked out with is from the push of now.
  * @returns {number} sum of the differences over the whole push [share]
  * @equation sum |held push - push| / sum push
  * @source none, measure for the fixed-point treatment of friction
  * @limits zero when nothing touches
  */
 gripGap(){
  const {contact,touching,touchCount,hold}=this
  let gap=0,push=0
  for(let i=0,c=11;i<touchCount;i++,c+=24){gap+=abs(hold[touching[i]]-contact[c]);push+=contact[c]}
  return push>0?gap/push:0
 }
 /** Works out all forces at the present shape and what is left over at every unknown.
  * @returns {number} sum of the sizes of all left-over forces; endless when a trial step overflowed [N]
  * @equation residual = outer - (kappa f_elastic(strained) + past); bodies: loads - hairs; cap: sum(S^T outer) - cap torque
  * @source PLAN.md L7, see relaxation
  * @limits moments count as force at an arm of 10 mm (bodies) or the head radius (cap)
  */
 evaluate(){
  const {residual,outer,elastic,past,kappa,slide,scalpCap}=this,{fixed,count}=this.mesh,base=3*count
  if(!this.stretchForces())return Infinity
  this.floorForces();this.pose()
  outer.set(this.loads);residual.fill(0,base)
  this.tieForces();this.bodyForces();this.tipForces()
  let sum=0
  for(let n=0,a=0;n<count;n++,a+=3){
   if(fixed[n]){residual[a]=residual[a+1]=residual[a+2]=0;continue}
   const x=residual[a]=outer[a]-kappa*elastic[a]-past[a],y=residual[a+1]=outer[a+1]-kappa*elastic[a+1]-past[a+1],z=residual[a+2]=outer[a+2]-kappa*elastic[a+2]-past[a+2]
   sum+=sqrt(x*x+y*y+z*z)
  }
  for(let b=base;b<base+6*this.bodies.length;b+=3)sum+=sqrt(residual[b]**2+residual[b+1]**2+residual[b+2]**2)
  if(scalpCap){
   let x=0,y=0,z=0
   for(let a=0,s=0;a<base;a+=3,s+=9){
    const p=outer[a],q=outer[a+1],r=outer[a+2]
    if(p===0&&q===0&&r===0)continue
    x+=slide[s]*p+slide[s+3]*q+slide[s+6]*r;y+=slide[s+1]*p+slide[s+4]*q+slide[s+7]*r;z+=slide[s+2]*p+slide[s+5]*q+slide[s+8]*r
   }
   scalpCap.evaluate()
   const b=base+6*this.bodies.length,t=scalpCap.torque,arm=scalpCap.arm
   residual[b]+=(x-t[0])/arm;residual[b+1]+=(y-t[1])/arm;residual[b+2]+=(z-t[2])/arm
   sum+=sqrt(residual[b]**2+residual[b+1]**2+residual[b+2]**2)
  }
  return sum
 }
 /** Puts together the stiffness of the whole system at the present shape.
  * @param {boolean} careful - true leaves out the part of the bodies' stiffness that can be negative [none]
  * @returns {undefined} fills matrix, border and core
  * @equation second derivative of the energy; friction and dead moments enter without their unsymmetric part
  * @source none, derived from the laws above
  * @limits left-out parts change the number of steps, never the balance that is reached
  */
 linearize(careful){
  const {matrix,shearPart,border,core,extra:m,touched,touchIndex,rim,scalpCap,bodies}=this,nu=this.mesh.nu,K=matrix.K
  const kappa=this.kappa*this.taken
  for(let i=0;i<K.length;i++)K[i]=kappa*shearPart[i]
  this.stretchStiffness();this.floorStiffness()
  if(m){
   for(let i=this.tieTouched;i<this.touchedCount;i++)touchIndex[touched[i]]=-1
   this.touchedCount=this.tieTouched
   if(scalpCap)for(let c=0;c<this.touchCount;c++)this.touch(this.touching[c])
   for(let k=this.tieCount;k<this.tieCount+this.barCount;k++)this.touch(this.tieCell[k])
   border.fill(0,0,3*this.touchedCount*m);core.fill(0)
   for(const body of bodies)body.bend.fill(0)
  }
  this.tieStiffnessInto(false,careful);this.tipStiffness(careful)
  if(m)this.bodyStiffness(careful)
  if(scalpCap){
   const b=6*bodies.length,s=1/scalpCap.arm**2
   for(let r=0;r<3;r++)for(let c=0;c<3;c++)core[(b+r)*m+b+c]+=s*scalpCap.stiffness[3*r+c]
  }
  // The rim is held by the galea: no coupling, unit diagonal.
  for(let i=0;i<rim.length;i++){
   const n=rim[i],k=45*n
   for(let j=0;j<45;j++)K[k+j]=0
   K[k]=K[k+4]=K[k+8]=1
   for(let t=0;t<4;t++){
    const from=n-(t===0?1:t===1?nu-1:t===2?nu:nu+1)
    if(from>=0)for(let j=0;j<9;j++)K[45*from+9+9*t+j]=0
   }
   const row=touchIndex[n]
   if(m&&row>=0)for(let j=0;j<3*m;j++)border[3*row*m+j]=0
  }
 }
 /** Stiffness of the hairs.
  * @param {boolean} alone - true for the neck alone, over skin that stands still [none]
  * @param {boolean} careful - true leaves out how the pulls of wound hairs turn with the loc, which can be negative [none]
  * @returns {undefined} adds to matrix, border, core and the bodies' bend
  * @equation M = F' u u^T + F/l (1 - u u^T); skin w_a w_b M; border -w_a M [1, -r x]; core [1, -r x]^T M [1, -r x]. Wound hairs: H = `woundStiffness` in place of M, Y^T H Y with Y = (shift, turn) to (straight way, turn of the way, way round): turn to straight way = -r x A, A = 1 - v' way m^T; turn to way round = coil v' s m, letters as in `tieForces`
  * @source derived from L8 to L10; r x = cross product with the arm; chain rule
  * @limits a hair with falling force would make M negative; the law must rise
  */
 tieStiffnessInto(alone=false,careful=false){
  const {tieCount,tieCell,tieWeight,tieBody,tieArm,tieGap,tiePull,tieCoil,tieSlide,tieExtension,tieForce,tieStiffness,touchIndex,border,core,extra:m,bodies,arm,scalpCap,kernel}=this,K=this.matrix.K,nu=this.mesh.nu
  const capAt=6*bodies.length,s=scalpCap?1/scalpCap.arm:0,{Q,T,slopes,H,ways,pulls}=kernel,all=tieCount+this.barCount
  for(let k=0,k3=0;k<all;k++,k3+=3){
   if(k===tieCount)this.turnKnots()
   // A hair pulls along itself, and its pull turns with it. A bar pushes along a fixed direction.
   const bar=k>=tieCount,length=tieExtension[k],slope=tieStiffness[k],pull=length>1e-9?tieForce[k]/length:slope,ratio=bar?0:pull
   if(pull===0&&slope===0)continue
   const x=tieGap[k3],y=tieGap[k3+1],z=tieGap[k3+2],along=length>1e-9?(slope-ratio)/(length*length):0,rx=tieArm[k3]/arm,ry=tieArm[k3+1]/arm,rz=tieArm[k3+2]/arm,b=6*tieBody[k],body=bodies[tieBody[k]],wound=!bar&&body.wind[0]>0
   let m0=ratio+along*x*x,m1=along*x*y,m2=along*x*z,m4=ratio+along*y*y,m5=along*y*z,m8=ratio+along*z*z
   if(wound){
    const {lay:{way:e,mine,wound:angle},wind}=body,far=tieCoil[k]*wind[0],round=tieCoil[k]*(angle>0?wind[1]:-wind[1])/arm
    woundPull(x,y,z,e,far,length,slopes);woundStiffness(x,y,z,e,far,length,tieForce[k],slope,slopes,H,careful)
    m0=H[0];m1=H[1];m2=H[2];m4=H[8];m5=H[9];m8=H[16]
    // ways = how the seven numbers of the hair move when the neck turns about each of the three axes, pulls = what that does to its seven pulls.
    for(let c=0;c<3;c++){
     const less=wind[1]*mine[c],p=(c===0?1:0)-less*e[0],q=(c===1?1:0)-less*e[1],r=(c===2?1:0)-less*e[2],i=7*c
     ways[i]=q*rz-r*ry;ways[i+1]=r*rx-p*rz;ways[i+2]=p*ry-q*rx
     ways[i+3]=ways[i+4]=ways[i+5]=0;ways[i+3+c]=1/arm;ways[i+6]=round*mine[c]
     for(let t=0;t<7;t++){let sum=0;for(let u=0;u<7;u++)sum+=H[7*t+u]*ways[i+u];pulls[i+t]=sum}
    }
   }
   const n0=tieCell[k],n1=n0+1,n2=n0+nu,n3=n2+1,w0=tieWeight[4*k],w1=tieWeight[4*k+1],w2=tieWeight[4*k+2],w3=tieWeight[4*k+3]
   if(!alone&&(w0||w1||w2||w3)){
    addBlock(K,45*n0,w0*w0,m0,m1,m2,m4,m5,m8);addBlock(K,45*n1,w1*w1,m0,m1,m2,m4,m5,m8);addBlock(K,45*n2,w2*w2,m0,m1,m2,m4,m5,m8);addBlock(K,45*n3,w3*w3,m0,m1,m2,m4,m5,m8)
    addBlock(K,45*n0+9,w0*w1,m0,m1,m2,m4,m5,m8);addBlock(K,45*n0+27,w0*w2,m0,m1,m2,m4,m5,m8);addBlock(K,45*n0+36,w0*w3,m0,m1,m2,m4,m5,m8)
    addBlock(K,45*n1+18,w1*w2,m0,m1,m2,m4,m5,m8);addBlock(K,45*n1+27,w1*w3,m0,m1,m2,m4,m5,m8);addBlock(K,45*n2+9,w2*w3,m0,m1,m2,m4,m5,m8)
   }
   Q[0]=m0;Q[1]=m1;Q[2]=m2;Q[6]=m1;Q[7]=m4;Q[8]=m5;Q[12]=m2;Q[13]=m5;Q[14]=m8
   if(wound){
    for(let r=0;r<3;r++)for(let c=0;c<3;c++){
     const side=Q[6*r+3+c]=pulls[7*c+r]
     let both=0
     for(let t=0;t<7;t++)both+=ways[7*r+t]*pulls[7*c+t]
     core[(b+r)*m+b+c]+=Q[6*r+c];core[(b+r)*m+b+3+c]+=side;core[(b+3+c)*m+b+r]+=side;core[(b+3+r)*m+b+3+c]+=both
    }
   }else{
    Q[3]=ry*m2-rz*m1;Q[4]=rz*m0-rx*m2;Q[5]=rx*m1-ry*m0
    Q[9]=ry*m5-rz*m4;Q[10]=rz*m1-rx*m5;Q[11]=rx*m4-ry*m1
    Q[15]=ry*m8-rz*m5;Q[16]=rz*m2-rx*m8;Q[17]=rx*m5-ry*m2
    for(let c=0;c<6;c++){
     const q0=Q[c],q1=Q[6+c],q2=Q[12+c]
     core[b*m+b+c]+=q0;core[(b+1)*m+b+c]+=q1;core[(b+2)*m+b+c]+=q2
     core[(b+3)*m+b+c]+=ry*q2-rz*q1;core[(b+4)*m+b+c]+=rz*q0-rx*q2;core[(b+5)*m+b+c]+=rx*q1-ry*q0
    }
   }
   if(!alone)for(let c=0;c<4;c++){
    const w=tieWeight[4*k+c]
    if(w===0)continue
    const at=3*touchIndex[n0+(c&1)+(c>>1)*nu]*m
    for(let r=0;r<3;r++)for(let j=0;j<6;j++)border[at+r*m+b+j]-=w*Q[6*r+j]
   }
   if(s&&!alone){
    const S=9*k
    for(let j=0;j<3;j++){
     const u=s*tieSlide[S+j],v=s*tieSlide[S+3+j],q=s*tieSlide[S+6+j]
     T[j]=m0*u+m1*v+m2*q;T[3+j]=m1*u+m4*v+m5*q;T[6+j]=m2*u+m5*v+m8*q
     for(let r=0;r<6;r++){const c=Q[r]*u+Q[6+r]*v+Q[12+r]*q;core[(b+r)*m+capAt+j]-=c;core[(capAt+j)*m+b+r]-=c}
    }
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)core[(capAt+i)*m+capAt+j]+=s*(tieSlide[S+i]*T[j]+tieSlide[S+3+i]*T[3+j]+tieSlide[S+6+i]*T[6+j])
    for(let c=0;c<4;c++){
     const w=tieWeight[4*k+c]
     if(w===0)continue
     const at=3*touchIndex[n0+(c&1)+(c>>1)*nu]*m
     for(let r=0;r<3;r++)for(let j=0;j<3;j++)border[at+r*m+capAt+j]+=w*T[3*r+j]
    }
   }
   // Turning a body also turns the direction in which its hairs pull.
   const {bend}=body,fx=tiePull[k3],fy=tiePull[k3+1],fz=tiePull[k3+2],dot=fx*rx+fy*ry+fz*rz
   bend[0]+=fx*rx-dot;bend[4]+=fy*ry-dot;bend[8]+=fz*rz-dot
   bend[1]+=(fx*ry+fy*rx)/2;bend[2]+=(fx*rz+fz*rx)/2;bend[5]+=(fy*rz+fz*ry)/2
  }
  if(all===tieCount)this.turnKnots()
 }
 /** Changes the part of the stiffness that comes from turning loaded arms for necks whose hairs are wound round each other: a further winding does not turn the arms of the hairs any more, it only winds them.
  * @returns {undefined} changes bend of the bodies; it has to hold the hairs already and nothing else yet
  * @equation bend N becomes N - v' (p m^T + m p^T) + k m m^T + `curl` of turn.js under h, with p = N way + way x G / 2, k = v'' (W - s way . G) + v'^2 way . N way, h = v' (s W - way . G); letters as in `tieForces`
  * @source derivative of the moment in `tieForces` with the pulls held, its even part
  * @limits none
  */
 turnKnots(){
  const {bodies,arm}=this,C=this.kernel.T
  for(const {wind:[wound,slope,rise],knot,lay,bend:N} of bodies){
   if(!wound)continue
   const {way:[x,y,z],mine:m}=lay,side=lay.wound>0?1:-1,W=knot[3],g=knot[4],h=knot[5],i=knot[6],along=x*g+y*h+z*i
   const a=arm*(N[0]*x+N[1]*y+N[2]*z),b=arm*(N[1]*x+N[4]*y+N[5]*z),c=arm*(N[2]*x+N[5]*y+N[8]*z)
   const p=slope*(a+(y*i-z*h)/2),q=slope*(b+(z*g-x*i)/2),r=slope*(c+(x*h-y*g)/2),k=rise*(W-side*along)+slope*slope*(x*a+y*b+z*c)
   lay.curl(slope*(side*W-along),C)
   N[0]+=(k*m[0]*m[0]-2*p*m[0]+C[0])/arm;N[4]+=(k*m[1]*m[1]-2*q*m[1]+C[4])/arm;N[8]+=(k*m[2]*m[2]-2*r*m[2]+C[8])/arm
   N[1]+=(k*m[0]*m[1]-p*m[1]-q*m[0]+C[1])/arm;N[2]+=(k*m[0]*m[2]-p*m[2]-r*m[0]+C[2])/arm;N[5]+=(k*m[1]*m[2]-q*m[2]-r*m[1]+C[5])/arm
  }
 }
 /** Stiffness of leash, twist, bow and spring, and the part that comes from turning loaded arms.
  * @param {boolean} careful - true lifts that part until it is not negative [none]
  * @returns {undefined} adds to core
  * @equation leash as for a hair with F' = k, 0 or the slope of its law; twist k m m^T - moment x dm/d(turn), m = `mine` of turn.js; bow k 1; spring S; bend = sym(f r^T) - (f . r) 1
  * @source derived from the energy of leash, twist and hairs
  * @limits second derivatives of the bow left out; they change steps, not the balance
  */
 bodyStiffness(careful){
  const {bodies,core,extra:m,arm}=this,M=this.kernel.T
  for(let i=0;i<bodies.length;i++){
   const body=bodies[i],b=6*i,bend=body.bend,leash=body.leash,pull=body.pull
   const size=sqrt(pull[0]**2+pull[1]**2+pull[2]**2)
   if(leash&&size>0){
    const l=leash.local,R=body.matrix,rx=(R[0]*l[0]+R[1]*l[1]+R[2]*l[2])/arm,ry=(R[3]*l[0]+R[4]*l[1]+R[5]*l[2])/arm,rz=(R[6]*l[0]+R[7]*l[1]+R[8]*l[2])/arm
    const x=pull[0]/size,y=pull[1]/size,z=pull[2]/size,held=size<(leash.maxN??Infinity)?body.leashHard:0
    const across=size/body.leashNow,along=held-across
    M[0]=across+along*x*x;M[1]=M[3]=along*x*y;M[2]=M[6]=along*x*z;M[4]=across+along*y*y;M[5]=M[7]=along*y*z;M[8]=across+along*z*z
    for(let c=0;c<6;c++){
     const p=c===0?1:c===4?rz:c===5?-ry:0,q=c===1?1:c===3?-rz:c===5?rx:0,s=c===2?1:c===3?ry:c===4?-rx:0
     const u=M[0]*p+M[1]*q+M[2]*s,v=M[3]*p+M[4]*q+M[5]*s,w=M[6]*p+M[7]*q+M[8]*s
     core[b*m+b+c]+=u;core[(b+1)*m+b+c]+=v;core[(b+2)*m+b+c]+=w
     core[(b+3)*m+b+c]+=ry*w-rz*v;core[(b+4)*m+b+c]+=rz*u-rx*w;core[(b+5)*m+b+c]+=rx*v-ry*u
    }
    const fx=pull[0],fy=pull[1],fz=pull[2],dot=fx*rx+fy*ry+fz*rz
    bend[0]-=fx*rx-dot;bend[4]-=fy*ry-dot;bend[8]-=fz*rz-dot
    bend[1]-=(fx*ry+fy*rx)/2;bend[2]-=(fx*rz+fz*rx)/2;bend[5]-=(fy*rz+fz*ry)/2
   }
   if(body.twist){
    const a=body.lay.mine,k=body.twist.stiffness/(arm*arm)
    body.lay.curl(-this.twistMoment(body),M)
    for(let r=0;r<3;r++)for(let c=0;c<3;c++)core[(b+3+r)*m+b+3+c]+=k*a[r]*a[c]
    for(const t of [0,1,2,4,5,8])bend[t]+=M[t]/arm
   }
   if(body.bow)for(let r=3;r<6;r++)core[(b+r)*(m+1)]+=body.bow.stiffness/(arm*arm)
   if(body.spring)this.springStiffness(body,b,careful)
   bend[3]=bend[1];bend[6]=bend[2];bend[7]=bend[5]
   if(careful){const low=lowestValue(bend);if(low<0)for(let k=0;k<9;k+=4)bend[k]-=low}
   for(let r=0;r<3;r++)for(let c=0;c<3;c++)core[(b+3+r)*m+b+3+c]+=bend[3*r+c]/arm
   for(let k=0;k<6;k++)core[(b+k)*(m+1)]+=this.damp
  }
 }
 /** Stiffness of the tip contact.
  * @param {boolean} careful - true leaves out the part that can be negative: skin rolls off a rounded edge [none]
  * @returns {undefined} adds to matrix, border and core
  * @equation k A n n^T - N (e e^T / r + g g^T / rho) + rate (1 - m m^T - s s^T / |s|^2 when slipping); e, g along the rounded edge and around the tip, m = direction of the push at the last regrip
  * @source derived from tipForces: second derivative of k A depth^2 / 2, and of the friction spring
  * @limits leaves out how friction grows with the push, because that part is not symmetric; it costs steps only
  */
 tipStiffness(careful){
  const {contact,touching,touchCount,touchIndex,border,core,extra:m,scalpCap,slide,bodies,tipAxis,lean}=this,K=this.matrix.K,M=this.kernel.T,[ax,ay,az]=tipAxis
  for(let i=0,c=0;i<touchCount;i++,c+=24){
   const n=touching[i],a=3*n,x=contact[c],y=contact[c+1],z=contact[c+2],kA=contact[c+3],sx=contact[c+4],sy=contact[c+5],sz=contact[c+6],rate=contact[c+7],slip=rate*contact[c+8],p=lean[a],q=lean[a+1],r=lean[a+2]
   M[0]=kA*x*x+rate*(1-p*p)-slip*sx*sx;M[4]=kA*y*y+rate*(1-q*q)-slip*sy*sy;M[8]=kA*z*z+rate*(1-r*r)-slip*sz*sz
   M[1]=kA*x*y-rate*p*q-slip*sx*sy;M[2]=kA*x*z-rate*p*r-slip*sx*sz;M[5]=kA*y*z-rate*q*r-slip*sy*sz
   const bow=contact[c+19]
   if(bow>0&&!careful){
    const bend=contact[c+15],ex=contact[c+16],ey=contact[c+17],ez=contact[c+18]
    const gx=ay*z-az*y,gy=az*x-ax*z,gz=ax*y-ay*x
    const long=gx*gx+gy*gy+gz*gz,w=long>0?bow/long:0
    M[0]-=bend*ex*ex+w*gx*gx;M[4]-=bend*ey*ey+w*gy*gy;M[8]-=bend*ez*ez+w*gz*gz
    M[1]-=bend*ex*ey+w*gx*gy;M[2]-=bend*ex*ez+w*gx*gz;M[5]-=bend*ey*ez+w*gy*gz
   }
   M[3]=M[1];M[6]=M[2];M[7]=M[5]
   for(let k=0;k<9;k++)K[45*n+k]+=M[k]
   if(!scalpCap)continue
   const b=6*bodies.length,s=1/scalpCap.arm,at=3*touchIndex[n]*m,S=9*n
   for(let r=0;r<3;r++)for(let j=0;j<3;j++)border[at+r*m+b+j]+=s*(M[3*r]*slide[S+j]+M[3*r+1]*slide[S+3+j]+M[3*r+2]*slide[S+6+j])
   for(let r=0;r<3;r++)for(let j=0;j<3;j++){
    let sum=0
    for(let u=0;u<3;u++)for(let v=0;v<3;v++)sum+=slide[S+3*u+r]*M[3*u+v]*slide[S+3*v+j]
    core[(b+r)*m+b+j]+=s*s*sum
   }
  }
 }
 /** Prepares the helper that keeps the solver fast: the incomplete factor of the skin, with necks and cap taken out by a border.
  * @returns {boolean} false when the skin's stiffness is not positive, not even with a raised diagonal; else matrix.U, answers and schur are filled
  * @equation [skin border; border^T core] = L D L^T with the skin replaced by its incomplete factor; schur = core - border^T M^-1 border
  * @source block elimination (established)
  * @limits when a pivot is not positive it tries without lumping, then with a raised diagonal, then the core alone; this costs steps, not accuracy
  */
 prepare(){
  const {matrix,border,answers,core,schur,extra:m,touched,touchedCount,column}=this
  if(!matrix.factor(this.lumping,0)&&!matrix.factor(0,0)){
   let raise=.001
   while(!matrix.factor(0,raise)){raise*=10;if(raise>10)return false}
  }
  if(!m)return true
  schur.set(core)
  for(let j=0;j<m;j++){
   const W=answers[j]
   column.fill(0)
   for(let t=0;t<touchedCount;t++){const a=3*touched[t];column[a]=border[3*t*m+j];column[a+1]=border[(3*t+1)*m+j];column[a+2]=border[(3*t+2)*m+j]}
   matrix.apply(column,W)
   for(let t=0;t<touchedCount;t++){
    const a=3*touched[t],x=W[a],y=W[a+1],z=W[a+2],b=3*t*m
    for(let i=0;i<m;i++)schur[i*m+j]-=border[b+i]*x+border[b+m+i]*y+border[b+2*m+i]*z
   }
  }
  this.bordered=cholesky(schur,m)
  if(this.bordered)return true
  schur.set(core)
  if(cholesky(schur,m))return true
  schur.fill(0)
  for(let i=0;i<m;i++)schur[i*m+i]=sqrt(max(abs(core[i*m+i]),1e-12))
  return true
 }
 /** Product of the whole coupled stiffness with a vector.
  * @param {Float64Array} x - movement of nodes, bodies and cap [mm]
  * @param {Float64Array} y - result [N]
  * @returns {undefined} fills y
  * @equation y = [K B; B^T C] x
  * @source none, linear algebra
  * @limits none
  */
 multiply(x,y){
  const {matrix,border,core,extra:m,touched,touchedCount,column}=this,base=column.length
  matrix.multiply(x,y)
  if(!m)return
  for(let i=0;i<m;i++){let s=0;for(let j=0;j<m;j++)s+=core[i*m+j]*x[base+j];y[base+i]=s}
  for(let t=0,b=0;t<touchedCount;t++,b+=3*m){
   const a=3*touched[t],p=x[a],q=x[a+1],r=x[a+2]
   let u=0,v=0,w=0
   for(let j=0;j<m;j++){
    const e=border[b+j],f=border[b+m+j],g=border[b+2*m+j],s=x[base+j]
    u+=e*s;v+=f*s;w+=g*s;y[base+j]+=e*p+f*q+g*r
   }
   y[a]+=u;y[a+1]+=v;y[a+2]+=w
  }
 }
 /** Applies the helper of prepare to a vector.
  * @param {Float64Array} r - left-over force [N]
  * @param {Float64Array} z - result [mm]
  * @returns {undefined} fills z
  * @equation z_b = schur^-1 (r_b - border^T M^-1 r_s), z_s = M^-1 (r_s - border z_b)
  * @source block elimination (established)
  * @limits none
  */
 precondition(r,z){
  const {matrix,border,answers,schur,extra:m,touched,touchedCount,small,column}=this,base=column.length
  matrix.apply(r,z)
  if(!m)return
  for(let j=0;j<m;j++)small[j]=r[base+j]
  if(this.bordered)for(let t=0,b=0;t<touchedCount;t++,b+=3*m){
   const a=3*touched[t],p=z[a],q=z[a+1],s=z[a+2]
   for(let j=0;j<m;j++)small[j]-=border[b+j]*p+border[b+m+j]*q+border[b+2*m+j]*s
  }
  choleskySolve(schur,small,m)
  for(let j=0;j<m;j++){
   const s=z[base+j]=small[j],W=answers[j]
   if(this.bordered)for(let a=0;a<base;a++)z[a]-=s*W[a]
  }
 }
 /** Solves the linear step with conjugate gradients.
  * @param {number} share - left-over to stop at, over the left-over at the start [share]
  * @returns {number} iterations; negative when the stiffness turned out not to be positive [none]
  * @equation K step = residual
  * @source Hestenes and Stiefel 1952 with a preconditioner (established)
  * @limits stops at cgLimit iterations; the Newton loop then goes on with the best step so far and the final left-over is always reported
  */
 linearSolve(share){
  const {residual,step,r,z,p,Kp,cgLimit}=this,n=r.length
  for(let i=0;i<n;i++){r[i]=residual[i];step[i]=0}
  this.precondition(r,z)
  let rz=0
  for(let i=0;i<n;i++){p[i]=z[i];rz+=r[i]*z[i]}
  const stop=share*share*rz
  if(!(rz>0))return 0
  for(let k=1;;k++){
   this.multiply(p,Kp)
   let curve=0
   for(let i=0;i<n;i++)curve+=p[i]*Kp[i]
   if(!(curve>0)){
    if(k===1)for(let i=0;i<n;i++)step[i]=p[i]
    return -k
   }
   const alpha=rz/curve
   for(let i=0;i<n;i++){step[i]+=alpha*p[i];r[i]-=alpha*Kp[i]}
   this.precondition(r,z)
   let next=0
   for(let i=0;i<n;i++)next+=r[i]*z[i]
   if(next<=stop||k>=cgLimit)return k
   const beta=next/rz
   rz=next
   for(let i=0;i<n;i++)p[i]=z[i]+beta*p[i]
  }
 }
 /** Remembers the present shape as the start of a step.
  * @returns {undefined} fills start and the starts of bodies and cap
  * @equation none, bookkeeping
  * @source none
  * @limits none
  */
 mark(){
  this.start.set(this.e)
  for(const body of this.bodies){body.shiftStart.set(body.shift);body.turnStart.set(body.turn)}
  if(this.scalpCap)this.scalpCap.mark()
 }
 /** Moves all unknowns along a direction from the marked start.
  * @param {Float64Array} way - direction of nodes, bodies and cap [mm]
  * @param {number} far - how far along it [none]
  * @returns {undefined} changes e, bodies and cap
  * @equation e = start + far way; turn = exp(far way / arm) turnStart
  * @source none, geometry of rotations
  * @limits a turn under 2e-9 rad is taken as straight
  */
 advance(way,far){
  const {e,start,bodies,arm,scalpCap}=this,base=e.length
  for(let i=0;i<base;i++)e[i]=start[i]+far*way[i]
  for(let i=0,b=base;i<bodies.length;i++,b+=6){
   const body=bodies[i],q=body.turnStart,s=body.shift,f=far/arm/2,x=f*way[b+3],y=f*way[b+4],z=f*way[b+5],half=sqrt(x*x+y*y+z*z)
   for(let k=0;k<3;k++)s[k]=body.shiftStart[k]+far*way[b+k]
   const w=cos(half),g=half>1e-9?sin(half)/half:1,X=g*x,Y=g*y,Z=g*z
   body.turn[0]=w*q[0]-X*q[1]-Y*q[2]-Z*q[3]
   body.turn[1]=w*q[1]+X*q[0]+Y*q[3]-Z*q[2]
   body.turn[2]=w*q[2]-X*q[3]+Y*q[0]+Z*q[1]
   body.turn[3]=w*q[3]+X*q[2]-Y*q[1]+Z*q[0]
   const size=1/sqrt(body.turn[0]**2+body.turn[1]**2+body.turn[2]**2+body.turn[3]**2)
   for(let k=0;k<4;k++)body.turn[k]*=size
  }
  if(scalpCap)scalpCap.advance(way,base+6*bodies.length,far/scalpCap.arm)
 }
 /** Finds the balance of everything that acts on the skin after a time step.
  * If it does not find it, `converged` is false, `reason` says why and time does not move on: call again to continue from where it stopped, or from the last balance when the end was worse than the start.
  * @param {number} dt - time since the last solve; 0 = at once, Infinity = fully eased [s]
  * @param {boolean} again - with dt = 0: the end of the last step once more, for example without a hair that has failed in it. No time passes for the skin, and the cap keeps mass and damping of that step [none]
  * @param {number} most - largest number of Newton steps [none]
  * @returns {object} report, the same object every time: {converged, reason, newton, cg, residualN: sum of the left-over forces, limitN: its limit, balanceN: size of the missing total force, tipForce: force of the skin on the tip, tipSlipShare: share of the push that slides, tipSquashMm, barN: push of the bars on the skin, all points together, gripGap, leashN: largest pull of a hand, leashSlipMm, slipping, tiesOutside, tiesMoved} [none, N, mm]
  * @equation kappa f_elastic(taken e - gone) + past = loads, the law of relaxation() over one step dt (see beginStep)
  * @source PLAN.md L7
  * @limits skin has no mass; dt = 0 and Infinity leave out the mass and damping of the cap as well, unless `again` is set
  */
 solve(dt=0,again=false,most=this.newtonLimit){
  if(!(dt>=0))throw new Error('solve needs a time step of zero or more seconds')
  const {report}=this
  report.newton=0;report.cg=0;report.eased=0;report.converged=false;report.reason=''
  this.beginStep(dt,again);this.strainKnown=false
  this.damp=0
  const began=this.foresee()
  let left=began,limit=this.allowed(),rounds=0,before=left,share=.1,careful=false,jump=0,fits=true,mix=1,regrips=0,gapBefore=Infinity
  if(left>limit&&this.floating()){left=this.easeNeck(.3*limit);before=left}
  while(true){
   // Friction follows the push once skin and push have settled for the friction of before, until it fits the push within gripFit.
   if(this.tip&&!fits&&left<=max(limit,.1*jump)){
    const gap=this.gripGap()
    if(gap>this.gripFit){
     if(regrips++===this.gripLimit){report.reason='friction and push do not settle together';break}
     // Where the gap hardly falls, a smaller share of the way is taken next; where it falls as it should, a larger one again.
     if(gap>(1-.3*mix)*gapBefore)mix=max(.1,mix/2)
     else if(gap<(1-.6*mix)*gapBefore)mix=min(1,2*mix)
     gapBefore=gap
     const change=this.regrip(mix)
     left+=change;jump=abs(change);before=max(left,before)
     continue
    }
    fits=true
   }
   if(left<=limit){
    if(!this.settleTip()&&!this.layBars(true,rounds>=3)){report.converged=true;break}
    if(rounds++===this.roundLimit){report.reason='the grip of the tip or the skin under a loc kept changing';break}
    left=this.evaluate();limit=this.allowed();before=left
    continue
   }
   if(report.newton>=most){report.reason='too many Newton steps';break}
   this.linearize(careful);report.newton++
   if(!this.prepare()){if(careful){report.reason='the stiffness is not positive';break}careful=true;continue}
   share=min(.1,max(.1*limit/left,.5*min(1,left/before)**1.5));before=left
   const count=this.linearSolve(share)
   report.cg+=abs(count)
   if(count<0&&!careful){careful=true;continue}
   careful=false
   let next=this.lineSearch(left)
   if(next===null){report.reason='no shorter step lowers the energy';break}
   if(next>limit&&this.floating())next=this.easeNeck(.3*limit)
   left=next;fits=false;limit=this.allowed()
  }
  report.residualN=left;report.limitN=limit;report.balanceN=this.imbalance()
  report.gripGap=this.tip?this.gripGap():0
  report.slipping=report.tipSlipShare>.999||report.leashSlipMm>0
  if(report.converged)this.endStep()
  else{
   if(!(left<began))this.goBack()
   if(again&&this.scalpCap)this.scalpCap.finish()
  }
  return report
 }
 /** Returns to the last shape that was in balance. Used when a solve failed and ended worse than it began, for example when a load has no balance at all.
  * @returns {undefined} changes skin, necks and cap
  * @equation none, bookkeeping
  * @source none
  * @limits see limits: skin-go-back
  */
 goBack(){
  const {e,kept,bodies,scalpCap}=this
  e.set(kept)
  for(let i=0;i<bodies.length;i++){bodies[i].shift.set(bodies[i].shiftKept);bodies[i].turn.set(bodies[i].turnKept)}
  if(scalpCap)scalpCap.back()
  this.evaluate()
 }
 /** Remembers the present shape as one that is in balance.
  * @returns {undefined} fills the copies that goBack uses
  * @equation none, bookkeeping
  * @source none
  * @limits none
  */
 keep(){
  const {e,kept,bodies}=this
  kept.set(e)
  for(let i=0;i<bodies.length;i++){bodies[i].shiftKept.set(bodies[i].shift);bodies[i].turnKept.set(bodies[i].turn)}
 }
 /** Starts a solve near its answer: when hand, twist, tip and loads go on as in the last step, the skin probably does too.
  * @returns {number} left-over force at the better of the two starts [N]
  * @equation start + far (last change), far = (input change . last input change) / |last input change|^2
  * @source established (extrapolation in the direction of loading)
  * @limits far is kept between -1 and 1.5; only the first guess depends on it, never the balance. It is dropped when it leaves more force over than no guess
  */
 foresee(){
  const {bodies,tip,input,inputChange,first,lastChange,arm}=this
  let dot=0,size=0,at=0
  /** Compares one number of the input with the last step.
   * @param {number} x - number of the input [N or mm]
   * @returns {undefined} adds to dot and size
   * @equation dot += change x last change, size += last change^2
   * @source none, bookkeeping
   * @limits none
   */
  const add=x=>{const change=x-input[at];dot+=change*inputChange[at];size+=inputChange[at]**2;inputChange[at]=change;input[at++]=x}
  for(let i=0;i<bodies.length;i++){
   const {force,moment,leash,twist,bow}=bodies[i]
   for(let k=0;k<3;k++)add(force[k])
   for(let k=0;k<3;k++)add(moment[k]/arm)
   for(let k=0;k<3;k++)add(leash?leash.point[k]:0)
   add(twist?twist.angle*arm:0)
   for(let k=1;k<4;k++)add(bow?2*arm*bow.turn[k]:0)
  }
  for(let k=0;k<3;k++)add(tip?tip.point[k]:0)
  this.store(first)
  const left=this.evaluate(),{elastic,past,kappa}=this
  this.begun=0
  for(let a=0;a<elastic.length;a+=3)this.begun+=sqrt((kappa*elastic[a]+past[a])**2+(kappa*elastic[a+1]+past[a+1])**2+(kappa*elastic[a+2]+past[a+2])**2)
  // A tip that is new starts without friction: how hard it pushes is only known once the skin has made way.
  const mix=this.tipKnown?1:0,plain=left+this.regrip(mix),far=size>0?min(1.5,max(-1,dot/size)):0
  if(far===0)return plain
  this.mark();this.advance(lastChange,far)
  const guess=this.evaluate()+this.regrip(mix)
  if(guess<plain)return guess
  this.advance(lastChange,0)
  return this.evaluate()+this.regrip(mix)
 }
 /** Writes all unknowns into one list.
  * @param {Float64Array} list - receives skin, shift and turn of the necks, turn of the cap [mm]
  * @returns {undefined} fills list
  * @equation turn as 2 (x, y, z of the quaternion) arm
  * @source none, bookkeeping
  * @limits good for small differences only, and used only for the first guess of foresee
  */
 store(list){
  const {e,bodies,arm,scalpCap}=this,base=e.length
  list.set(e)
  for(let i=0,b=base;i<bodies.length;i++,b+=6)for(let k=0;k<3;k++){list[b+k]=bodies[i].shift[k];list[b+3+k]=2*arm*bodies[i].turn[1+k]}
  if(scalpCap)for(let k=0;k<3;k++)list[base+6*bodies.length+k]=scalpCap.arm*scalpCap.turn[k]
 }
 /** Can the neck be balanced alone first? Only one that is held by a spring too, so that it finds a balance on every side.
  * @returns {boolean} true for one neck on hairs and a spring, without a fingertip
  * @equation none, bookkeeping
  * @source this file
  * @limits skin-neck-first
  */
 floating(){return this.bodies.length===1&&!!this.bodies[0].spring&&this.tieCount>0&&!this.tip}
 /** Force that is left over on the neck alone.
  * @returns {number} its size, turning parts over the arm [N]
  * @equation as `evaluate`, without the skin
  * @source this file
  * @limits none
  */
 neckLeft(){
  const {residual}=this,b=this.e.length
  residual.fill(0,b);this.pose();this.tieForces();this.bodyForces()
  return sqrt(residual[b]**2+residual[b+1]**2+residual[b+2]**2)+sqrt(residual[b+3]**2+residual[b+4]**2+residual[b+5]**2)
 }
 /** Finds the balance of the neck alone, over skin that stands still.
  * When a loc is let go, its hairs turn slack and taut one after the other. That takes many small steps, and without the skin each of them costs a tenth.
  * @param {number} goal - left-over force to stop at [N]
  * @returns {number} left-over of the whole system afterwards [N]
  * @equation Newton steps with 6 unknowns on the same forces as the whole system
  * @source nonlinear elimination: the stiff small part is balanced first (established); it changes the way to the balance, not the balance
  * @limits skin-neck-first
  */
 easeNeck(goal){
  const {core,extra:m,step,residual,bodies,neck}=this,b=this.e.length
  /** Force that is left over on the neck, for the line search.
   * @returns {number} see `neckLeft` [N]
   * @equation see `neckLeft`
   * @source this file
   * @limits none
   */
  const look=()=>this.neckLeft()
  let left=this.neckLeft(),careful=false
  for(let round=0;left>goal&&round<this.newtonLimit;round++){
   core.fill(0);bodies[0].bend.fill(0)
   this.tieStiffnessInto(true,careful);this.bodyStiffness(careful)
   for(let r=0;r<6;r++)for(let c=0;c<6;c++)neck[6*r+c]=core[r*m+c]
   if(!cholesky(neck,6)){if(careful)break;careful=true;continue}
   careful=false
   step.fill(0)
   for(let k=0;k<6;k++)step[b+k]=residual[b+k]
   choleskySolve(neck,step.subarray(b,b+6),6)
   const next=this.lineSearch(left,look)
   if(next===null)break
   left=next;this.report.eased++
  }
  return this.evaluate()
 }
 /** Push on the only neck over skin whose place is given, and how it changes when the neck moves. For a loc in motion, which moves its neck many times between two balances of the skin.
  * @param {Float64Array} skin - movement of the skin under every tie and every point of the bar, 3 per tie, see `skinUnder` in site.js [mm]
  * @param {Float64Array} push - receives three forces and three moments about the middle of the neck where it is now [N, N mm]
  * @param {Float64Array} hold - receives the 6 x 6 stiffness for small shifts and turns of the neck, by rows [N/mm, N, N mm]
  * @param {boolean} careful - true lifts the part of the stiffness that can be negative [none]
  * @returns {undefined} fills push and hold; the pose of the neck is the one that stands in the body
  * @equation as `evaluate` and `linearize`, for the six numbers of the neck alone
  * @source this file
  * @limits skin-neck-first
  */
 neckOver(skin,push,hold,careful=false){
  const {core,extra:m,residual,bodies,arm}=this,b=this.e.length
  residual.fill(0,b);this.turnBodies();this.tieForces(skin);this.bodyForces()
  this.damp=0;core.fill(0);bodies[0].bend.fill(0)
  this.tieStiffnessInto(true,careful);this.bodyStiffness(careful)
  for(let r=0;r<6;r++){
   const wide=r<3?1:arm
   push[r]=residual[b+r]*wide
   for(let c=0;c<6;c++)hold[6*r+c]=core[r*m+c]*wide*(c<3?1:arm)
  }
 }
 /** Goes along the step as far as the energy falls.
  * @param {number} before - sum of the left-over forces at the start [N]
  * @param {Function} [look] - gives the left-over force in the pose now; that of the whole system when left out, see `evaluate` [N]
  * @returns {number} left-over force after the step, or null when even the shortest step fails [N]
  * @equation slope(far) = -residual . step; accept when the energy still falls there, or when less force is left over and slope <= 0.9 |slope(0)|; else shorten by the secant between the last falling and the last rising place
  * @source line search on the slope of the energy (established); the slope is used because the hair law gives forces, not energies
  * @limits at most 40 shortenings, each to between a tenth and 0.7 of the step
  */
 lineSearch(before,look=()=>this.evaluate()){
  const {residual,step,bodies}=this,n=step.length,base=this.e.length
  let slope=0,push=0,move=0
  for(let i=0;i<n;i++)slope+=residual[i]*step[i]
  for(let i=base;i<base+6*bodies.length;i++){push+=residual[i]**2;move+=step[i]**2}
  this.mark()
  let low=0,down=slope,high=0,up=0,far=1
  for(let tries=0;tries<40;tries++){
   this.advance(step,far)
   const left=look()
   let now=Infinity
   if(left<Infinity){now=0;for(let i=0;i<n;i++)now-=residual[i]*step[i]}
   if((now<=0||now<=.9*slope&&left<before)&&(far===1||now>=-.5*slope)){
    // A neck on slack hairs is almost free: hold it by a spring that allows a step of about this length.
    this.damp=far<.5?max(this.damp,sqrt(push/move)/far):this.damp/8
    return left
   }
   if(now>0){high=far;up=now}else{low=far;down=-now}
   far=low+(high-low)*(up<Infinity?min(.9,max(.1,down/(down+up))):.25)
  }
  return null
 }
 /** Largest left-over force that counts as balance.
  * @returns {number} limit for the sum of the sizes of all left-over forces [N]
  * @equation tolerance (the larger of: sum of all outside forces, sum of the forces in the skin when the step began) + least
  * @source none, numerical choice: the sum of sizes is never smaller than the missing part of the balance
  * @limits see limits: skin-balance
  */
 allowed(){
  const {loads,bodies,report,arm,begun}=this
  let sum=report.leashN+sqrt(report.tipForce[0]**2+report.tipForce[1]**2+report.tipForce[2]**2)
  for(let a=0;a<loads.length;a+=3)sum+=sqrt(loads[a]**2+loads[a+1]**2+loads[a+2]**2)
  for(let i=0;i<bodies.length;i++){const {force:f,moment:m}=bodies[i];sum+=sqrt(f[0]**2+f[1]**2+f[2]**2)+sqrt(m[0]**2+m[1]**2+m[2]**2)/arm}
  return this.tolerance*max(sum,begun)+this.least
 }
 /** Sets the time law, the cap and the tip for a new step.
  * @param {number} dt - time step [s]
  * @param {boolean} again - the cap goes back to the start of its last step instead of beginning a new one [none]
  * @returns {undefined} fills kappa, past, taken and gone
  * @equation force: c = exp(-dt/t1), m = a (t1/dt)(1 - c), kappa = 1 - a + m, past = c memory - m f_elastic(old); shape: c = exp(-dt/t2), taken = 1 - b (1 - c), gone = c crept; a, t1, b, t2 as in relaxedShare
  * @source PLAN.md L7; exact decay of each part, straight change of force and end value of the movement over the step (established)
  * @limits none
  */
 beginStep(dt,again=false){
  const {time,ease,memory,elasticOld,past,crept,gone}=this,x=dt/time.forceTime
  ease.force=exp(-x);ease.creep=exp(-dt/time.creepTime)
  ease.gain=time.force*(x===0?1:x===Infinity?0:-expm1(-x)/x)
  this.kappa=1-time.force+ease.gain;this.taken=1-time.creep*(1-ease.creep)
  for(let i=0;i<past.length;i++){past[i]=ease.force*memory[i]-ease.gain*elasticOld[i];gone[i]=ease.creep*crept[i]}
  if(this.scalpCap){if(again)this.scalpCap.again();else this.scalpCap.begin(dt)}
  for(const body of this.bodies)this.bear(body)
  this.pose()
  if(!this.tip){this.tipKnown=false;this.grip.fill(0);this.sliding.fill(0);this.hold.fill(0)}
  this.coverSkin();this.layBars()
 }
 /** After a balance was found: lets nodes that reached their start friction slide.
  * @returns {boolean} true when something changed and the balance must be found again
  * @equation start friction holds until it is reached, then moving friction
  * @source Coulomb friction with two values (established)
  * @limits a node that starts to slide stays sliding until the end of the step
  */
 settleTip(){
  if(!this.tip)return false
  let changed=false
  for(let i=0;i<this.touchCount;i++){const n=this.touching[i];if(this.atLimit[n]&&!this.sliding[n]){this.sliding[n]=1;changed=true}}
  return changed
 }
 /** Stores what the next step needs to know: how far the skin has given in, grip of the tip, motion of the cap.
  * @returns {undefined}
  * @equation memory = c memory + m (f_elastic(new) - f_elastic(old)); crept = c crept + (1 - c) b e, each with its own c
  * @source PLAN.md L7
  * @limits none
  */
 endStep(){
  const {memory,elastic,elasticOld,crept,ease,time,e,grip,sliding,hold,contact,touching,touchCount,tip}=this,follow=(1-ease.creep)*time.creep
  for(let i=0;i<memory.length;i++){memory[i]=ease.force*memory[i]+ease.gain*(elastic[i]-elasticOld[i]);elasticOld[i]=elastic[i];crept[i]=ease.creep*crept[i]+follow*e[i]}
  if(tip){
   const {atLimit}=this
   grip.fill(0)
   for(let i=0,c=0;i<touchCount;i++,c+=24){
    const n=touching[i],s=contact[c+9]
    grip[3*n]=s*contact[c+4];grip[3*n+1]=s*contact[c+5];grip[3*n+2]=s*contact[c+6]
    if(!atLimit[n])sliding[n]=0
    atLimit[n]=2
   }
   for(let n=0;n<sliding.length;n++){if(atLimit[n]!==2){sliding[n]=0;hold[n]=0}atLimit[n]=0}
   this.tipBefore[0]=tip.point[0];this.tipBefore[1]=tip.point[1];this.tipBefore[2]=tip.point[2];this.tipKnown=true
  }
  if(this.scalpCap)this.scalpCap.finish()
  // a step that failed must not move the place from which friction counts
  this.before.set(this.d);this.keep()
  const {lastChange,first}=this
  this.store(lastChange)
  for(let i=0;i<first.length;i++)lastChange[i]-=first[i]
 }
 /** Size of the sum of all forces on skin and necks: outside loads against what skull and rim hold.
  * @returns {number} missing part of the balance [N]
  * @equation | loads + body forces + leash + tip + rim - sum(kappa f_elastic + past) over all nodes |
  * @source Newton's third law
  * @limits membrane, shear and hair forces cancel in pairs and drop out, so only the springs and the rim remain on the right
  */
 imbalance(){
  const {loads,elastic,past,kappa,bodies,report,farPull,outer,rim}=this
  let x=-report.tipForce[0],y=-report.tipForce[1],z=-report.tipForce[2]
  for(let a=0;a<loads.length;a+=3){x+=loads[a]-kappa*elastic[a]-past[a];y+=loads[a+1]-kappa*elastic[a+1]-past[a+1];z+=loads[a+2]-kappa*elastic[a+2]-past[a+2]}
  for(let i=0;i<bodies.length;i++){const {force,pull,spring,springForce:w}=bodies[i];x+=force[0]+pull[0];y+=force[1]+pull[1];z+=force[2]+pull[2];if(spring){x+=w[0];y+=w[1];z+=w[2]}}
  x-=farPull[0];y-=farPull[1];z-=farPull[2]
  // what the galea has to add at the rim to keep it in place
  for(let i=0;i<rim.length;i++){const a=3*rim[i];x+=kappa*elastic[a]+past[a]-outer[a];y+=kappa*elastic[a+1]+past[a+1]-outer[a+1];z+=kappa*elastic[a+2]+past[a+2]-outer[a+2]}
  return sqrt(x*x+y*y+z*z)
 }
 /** Movement of the skin at a place on the scalp.
  * @param {number} u - side coordinate of the head map [rad]
  * @param {number} v - front to back coordinate of the head map [rad]
  * @param {Array} out - receives [x, y, z] [mm]
  * @param {Float64Array} from - nodal movement that is read: `d`, or `e` for the movement without the glide of the scalp [mm]
  * @returns {boolean} true inside the window; outside, only the slide of the cap is given, and nothing for `e`
  * @equation bilinear between the four nodes around the place
  * @source none, geometry
  * @limits between nodes the skin is taken as straight: in the coarse part, 15 mm and more from the middle, small lifts read up to 13 % too high
  */
 shift(u,v,out,from=this.d){
  const {mesh,spot,corner,scalpCap}=this
  mesh.find(u,v,spot)
  const cell=this.locate(spot[0],spot[1],corner,0)
  if(cell<0){
   if(scalpCap&&from===this.d)scalpCap.slide(u,v,out)
   else out[0]=out[1]=out[2]=0
   return false
  }
  const a=3*cell,b=a+3*mesh.nu
  for(let k=0;k<3;k++)out[k]=corner[0]*from[a+k]+corner[1]*from[a+3+k]+corner[2]*from[b+k]+corner[3]*from[b+3+k]
  return true
 }
 /** Movement of a point that is fixed to a neck.
  * @param {number} i - number of the body [none]
  * @param {Array} point - point measured from the body's origin, at rest [mm]
  * @param {Array} out - receives [x, y, z] [mm]
  * @returns {Array} out
  * @equation shift + turn(point) - point
  * @source none, geometry of a rigid body
  * @limits none
  */
 bodyShift(i,point,out){
  const {shift,matrix:M}=this.bodies[i],[x,y,z]=point
  out[0]=shift[0]+M[0]*x+M[1]*y+M[2]*z-x;out[1]=shift[1]+M[3]*x+M[4]*y+M[5]*z-y;out[2]=shift[2]+M[6]*x+M[7]*y+M[8]*z-z
  return out
 }
 /** Largest stretch of the skin at a node since rest, for shading.
  * @param {number} node - node of the window [none]
  * @returns {number} largest stretch minus 1; negative where the skin is squeezed both ways [ratio]
  * @equation sqrt(largest principal value of F^T F) - 1, mean of the triangles around the node by area
  * @source none, geometry
  * @limits the stretch at rest (setting skinStretch) is not included
  */
 strain(node){
  if(!this.strainKnown){
   const {element,shape,e,nodeStretch,nodeShare,elementCount}=this
   nodeStretch.fill(0);nodeShare.fill(0)
   for(let t=0,s=0;t<elementCount;t++,s+=14){
    const i=element[3*t],j=element[3*t+1],l=element[3*t+2],g1=shape[s],g2=shape[s+1],g3=shape[s+2],a=shape[s+12]
    const x=shape[s+3]+e[j]-e[i],y=shape[s+4]+e[j+1]-e[i+1],z=shape[s+5]+e[j+2]-e[i+2]
    const f0=x*g1,f1=y*g1,f2=z*g1,h0=x*g2+(shape[s+6]+e[l]-e[i])*g3,h1=y*g2+(shape[s+7]+e[l+1]-e[i+1])*g3,h2=z*g2+(shape[s+8]+e[l+2]-e[i+2])*g3
    const p=f0*f0+f1*f1+f2*f2,q=h0*h0+h1*h1+h2*h2,r=f0*h0+f1*h1+f2*h2,long=sqrt((p+q)/2+sqrt((p-q)**2/4+r*r))-1
    for(let k=0;k<3;k++){const n=element[3*t+k]/3;nodeStretch[n]+=a*long;nodeShare[n]+=a}
   }
   for(let n=0;n<nodeStretch.length;n++)nodeStretch[n]/=nodeShare[n]
   this.strainKnown=true
  }
  return this.nodeStretch[node]
 }
 /** Adds a dead load at a place on the skin, for example the weight of a loc that is not simulated here.
  * @param {number} u - side coordinate [rad]
  * @param {number} v - front to back coordinate [rad]
  * @param {Array} force - [x, y, z] [N]
  * @returns {boolean} false when the place lies outside the window and nothing was added
  * @equation shares of the four nodes around the place, as in shift()
  * @source none, consistent with shift()
  * @limits adds to `loads`; clear it with loads.fill(0)
  */
 loadAt(u,v,force){
  const {mesh,loads,spot,corner}=this
  mesh.find(u,v,spot)
  const cell=this.locate(spot[0],spot[1],corner,0)
  if(cell<0)return false
  const a=3*cell,b=a+3*mesh.nu
  for(let k=0;k<3;k++){loads[a+k]+=corner[0]*force[k];loads[a+3+k]+=corner[1]*force[k];loads[b+k]+=corner[2]*force[k];loads[b+3+k]+=corner[3]*force[k]}
  return true
 }
 /** Energy that is stored at the present shape, part by part, as if its force had not eased. Work that went into creep is not in it.
  * @returns {object} {stretch, shear, floor, ties, bar, leash, twist, bow, spring, tip, cap, total} [N mm]
  * @equation integrals of the laws L1 to L6; hairs by 64-point quadrature of the law from the rest extension
  * @source the same laws as the forces, written out a second time
  * @limits for checks, not for speed; slipping friction and a slipping hand are losses and are not counted; a leash with a law of its own counts as a straight spring
  */
 energy(){
  const {element,shape,strained:e,L,elementCount,idle,bodies,scalpCap}=this,{rest,normal,area,count}=this.mesh,law=this.lawAt(0)
  const out={stretch:0,shear:0,floor:0,ties:0,bar:0,leash:0,twist:0,bow:0,spring:0,tip:0,cap:0}
  for(let t=0;t<elementCount;t++){
   const [a,b,c]=[0,1,2].map(k=>element[3*t+k]/3),s=14*t,g=shape.subarray(s,s+3),n=shape.subarray(s+9,s+12)
   const x=[0,1,2].map(k=>rest[3*b+k]+e[3*b+k]-rest[3*a+k]-e[3*a+k]),y=[0,1,2].map(k=>rest[3*c+k]+e[3*c+k]-rest[3*a+k]-e[3*a+k]),f=x.map(v=>v*g[0]),h=x.map((v,k)=>v*g[1]+y[k]*g[2])
   const p=f[0]**2+f[1]**2+f[2]**2,q=h[0]**2+h[1]**2+h[2]**2,r=f[0]*h[0]+f[1]*h[1]+f[2]*h[2],m=(p+q)/2,w=sqrt((p-q)**2/4+r*r)
   out.stretch+=shape[s+12]*(law.stretch(sqrt(L*(m+w)),sqrt(L*max(0,m-w))).energy-law.stretch(sqrt(L),sqrt(L)).energy)
   const u=[0,1,2].reduce((x,k)=>x+n[k]*(e[3*b+k]-e[3*a+k]),0),v=[0,1,2].reduce((x,k)=>x+n[k]*(e[3*c+k]-e[3*a+k]),0)
   out.shear+=shape[s+13]/2*((u*g[0])**2+(u*g[1]+v*g[2])**2)
  }
  const kt=this.tip?tipFactor(this.tip.width??2*this.tip.radius):1
  for(let n=0;n<count;n++){
   const law=this.lawAt(n),x=e[3*n],y=e[3*n+1],z=e[3*n+2],w=x*normal[3*n]+y*normal[3*n+1]+z*normal[3*n+2],tt=max(0,x*x+y*y+z*z-w*w),over=max(0,-w/law.h-skinNumbers.soft)
   out.floor+=area[n]*(law.kn*(w*w/2+(w>0?law.c3*w**4/(4*law.h**2):0))+kt*law.kc*law.h*over**2.5/2.5+law.ks*(tt/2+law.c3*tt*tt/(4*law.h**2)))
   out.stretch-=idle[3*n]*x+idle[3*n+1]*y+idle[3*n+2]*z
  }
  if(this.tieCount){
   const {tieCount:k,tieRest,tieLocal,tieBody,tieExtension}=this,first=new Float64Array(k),x=new Float64Array(k),f=new Float64Array(k),stiff=new Float64Array(k),node=[-.861136311594,-.339981043585,.339981043585,.861136311594],weight=[.347854845137,.652145154863,.652145154863,.347854845137]
   for(let i=0;i<k;i++){const o=bodies[tieBody[i]].origin;first[i]=Math.hypot(o[0]+tieLocal[3*i]-tieRest[3*i],o[1]+tieLocal[3*i+1]-tieRest[3*i+1],o[2]+tieLocal[3*i+2]-tieRest[3*i+2])}
   for(let part=0;part<16;part++)for(let q=0;q<4;q++){
    const share=(part+(node[q]+1)/2)/16
    for(let i=0;i<k;i++)x[i]=first[i]+share*(tieExtension[i]-first[i])
    this.law(x,f,stiff)
    for(let i=0;i<k;i++)out.ties+=weight[q]/32*f[i]*(tieExtension[i]-first[i])
   }
  }
  for(let i=0,k=this.tieCount;i<this.barCount;i++,k++){
   const n=this.tieCell[k],{origin:o,shift:s,matrix:M}=bodies[this.tieBody[k]],l=this.tieLocal.subarray(3*k,3*k+3),soft=skinNumbers.barFuzz
   const over=max(0,this.barLength[i]-[0,1,2].reduce((sum,r)=>sum+normal[3*n+r]*(o[r]+s[r]+M[3*r]*l[0]+M[3*r+1]*l[1]+M[3*r+2]*l[2]-rest[3*n+r]-this.d[3*n+r]),0))
   out.bar+=this.barStiffness[i]*(over*over/2-soft*over+soft*soft*Math.log(1+over/soft))
  }
  for(const body of bodies){
   if(body.leash){const T=sqrt(body.pull[0]**2+body.pull[1]**2+body.pull[2]**2);out.leash+=T*T/(2*body.leash.stiffness)}
   if(body.twist){const m=this.twistMoment(body);out.twist+=m*m/(2*body.twist.stiffness)}
   if(body.bow){const m=this.bent(body);out.bow+=body.bow.stiffness/2*(m[0]**2+m[1]**2+m[2]**2)}
   if(body.spring){const m=this.sprung(body),{matrix:S,at,bias=nothing,prop=null}=body.spring;for(let r=0;r<6;r++){out.spring-=bias[r]*(m[r]+at[r]);for(let c=0;c<6;c++)out.spring+=m[r]*S[6*r+c]*m[c]/2};if(prop){const [w,x,y,z]=this.leaned(body);out.spring+=2*prop.stiffness*(w>0?x*x+y*y+z*z:1)}}
  }
  for(let i=0;i<this.touchCount;i++){const c=24*i,kA=this.contact[c+3],depth=kA>0?this.contact[c+11]/kA:0,s=(this.contact[c+4]**2+this.contact[c+5]**2+this.contact[c+6]**2)*this.contact[c+9]**2;out.tip+=kA*depth**2/2+this.contact[c+10]*s/2}
  if(scalpCap)out.cap=scalpCap.energy()
  out.total=Object.values(out).reduce((x,y)=>x+y,0)
  return out
 }
 /** The skin laws at a node.
  * @param {number} n - node [none]
  * @returns {object} result of skinLaws for the tissue there
  * @equation none, bookkeeping
  * @source see skinLaws
  * @limits none
  */
 lawAt(n){
  const {whole,dermis,fat,press}=this.mesh
  return skinLaws(this.settings,{whole:whole[n],dermis:dermis[n],fat:fat[n],press:press[n]})
 }
 /** Tallies forces and moments on skin and necks a second way: springs from the laws of skinLaws, rim from the triangles.
  * @returns {object} {outside, floor, rim, resting, shearCouple: {force:[3], moment:[3]}, missingN, missingNmm} [N, N mm]
  * @equation outside + floor + rim + resting = 0; moments about the middle node, plus the couple S grad(w) x n that the shear layer hands to the skull
  * @source Newton's third law
  * @limits only for skin that has not eased (first solve with dt = 0). With a cap the skin's own frame is not turned with the slide, so moments are off by the slide angle (up to 0.1) times the moment inside the skin
  */
 forces(){
  const {strained:e,d,loads,bodies,elastic,outer,idle,shape,state,element,elementCount,contact,touching,touchCount}=this,{rest,normal,area,fixed,count,nu,nv}=this.mesh,mid=3*((nv>>1)*nu+(nu>>1)),O=[rest[mid],rest[mid+1],rest[mid+2]]
  const out=Object.fromEntries(['outside','floor','rim','resting','shearCouple'].map(name=>[name,{force:[0,0,0],moment:[0,0,0]}]))
  /** Adds a force that acts at a point to one part of the tally.
   * @param {object} part - {force, moment} [N, N mm]
   * @param {Array} p - point [mm]
   * @param {Array} f - force [N]
   * @returns {undefined} changes part
   * @equation force += f, moment += (p - O) x f
   * @source none, mechanics
   * @limits none
   */
  const put=(part,p,f)=>{const [x,y,z]=[p[0]-O[0],p[1]-O[1],p[2]-O[2]],m=part.moment;for(let k=0;k<3;k++)part.force[k]+=f[k];m[0]+=y*f[2]-z*f[1];m[1]+=z*f[0]-x*f[2];m[2]+=x*f[1]-y*f[0]}
  const kt=this.tip?this.tip.width??2*this.tip.radius:skinNumbers.widthUnit*skinNumbers.widthFactor**(-1/skinNumbers.widthPower)
  for(let n=0;n<count;n++){
   const a=3*n,x=[e[a],e[a+1],e[a+2]],m=[normal[a],normal[a+1],normal[a+2]],p=[rest[a]+d[a],rest[a+1]+d[a+1],rest[a+2]+d[a+2]],law=this.lawAt(n)
   const w=x[0]*m[0]+x[1]*m[1]+x[2]*m[2],t=x.map((v,k)=>v-w*m[k]),long=Math.hypot(...t),q=long>0?law.side(long)/long:0,r=w>0?law.lift(w):-law.press(-w,kt)
   put(out.floor,p,m.map((v,k)=>-area[n]*(r*v+q*t[k])))
   put(out.resting,p,[idle[a],idle[a+1],idle[a+2]])
   put(out.outside,p,[loads[a],loads[a+1],loads[a+2]])
   if(fixed[n])put(out.rim,p,[0,1,2].map(k=>elastic[a+k]-outer[a+k]))
  }
  for(let t=0;t<elementCount;t++){
   const s=14*t,m=8*t,[b,c]=[element[3*t+1],element[3*t+2]],a=element[3*t],n=shape.subarray(s+9,s+12),u=[0,1,2].reduce((x,k)=>x+n[k]*(e[b+k]-e[a+k]),0),v=[0,1,2].reduce((x,k)=>x+n[k]*(e[c+k]-e[a+k]),0),gx=u*shape[s],gy=u*shape[s+1]+v*shape[s+2],S=shape[s+13]
   const y=[0,1,2].map(k=>S*(gx*state[m+k]+gy*state[m+3+k])),M=out.shearCouple.moment
   M[0]-=y[1]*n[2]-y[2]*n[1];M[1]-=y[2]*n[0]-y[0]*n[2];M[2]-=y[0]*n[1]-y[1]*n[0]
  }
  for(let i=0;i<touchCount;i++){const a=3*touching[i],c=24*i,rate=contact[c+7],N=contact[c+11];put(out.outside,[rest[a]+d[a],rest[a+1]+d[a+1],rest[a+2]+d[a+2]],[0,1,2].map(k=>-N*contact[c+k]-rate*contact[c+4+k]))}
  for(const body of bodies){
   const p=body.origin.map((x,k)=>x+body.shift[k]),R=body.matrix,m=out.outside.moment
   put(out.outside,p,body.force)
   const load=body.spring?this.momentOn(body):body.moment
   // The skin gets what wound hairs pass on from the caller, so here it counts as a load from outside.
   for(let k=0;k<3;k++)m[k]+=load[k]+body.pass[k]
   if(body.leash){const l=body.leash.local;put(out.outside,[0,1,2].map(k=>p[k]+R[3*k]*l[0]+R[3*k+1]*l[1]+R[3*k+2]*l[2]),Array.from(body.pull))}
   if(body.twist){const push=this.twistMoment(body);for(let k=0;k<3;k++)m[k]+=push*body.lay.mine[k]}
   if(body.bow){const left=this.bent(body);for(let k=0;k<3;k++)m[k]-=body.bow.stiffness*left[k]}
   if(body.spring){this.springPush(body);put(out.outside,p,Array.from(body.springForce.subarray(0,3)));for(let k=0;k<3;k++)m[k]+=body.springForce[3+k]}
  }
  const parts=Object.values(out),[missingN,missingNmm]=['force','moment'].map(key=>Math.hypot(...[0,1,2].map(k=>parts.reduce((x,part)=>x+part[key][k],0))))
  out.missingN=missingN;out.missingNmm=missingNmm
  return out
 }
 /** Everything the next solve depends on, except what the caller sets (loads, leash, twist, bow, tip, forces).
  * @returns {object} plain object of numbers and typed arrays
  * @equation none, bookkeeping
  * @source none
  * @limits belongs to one window and one group of settings; ties are not stored
  */
 snapshot(){
  const {e,crept,memory,elasticOld,grip,sliding,hold,tipBefore,tipKnown,report,bodies,scalpCap,lastChange,input,inputChange}=this
  return {e:e.slice(),crept:crept.slice(),memory:memory.slice(),elasticOld:elasticOld.slice(),grip:grip.slice(),sliding:sliding.slice(),hold:hold.slice(),tipBefore:Array.from(tipBefore),tipKnown,tipSlipShare:report.tipSlipShare,tipForce:Array.from(report.tipForce),leashN:report.leashN,leashSlipMm:report.leashSlipMm,lastChange:lastChange.slice(),input:input.slice(),inputChange:inputChange.slice(),
   bodies:bodies.map(({shift,turn})=>({shift:Array.from(shift),turn:Array.from(turn)})),cap:scalpCap?scalpCap.snapshot():null}
 }
 /** Goes back to a stored state.
  * @param {object} saved - result of snapshot, also after a round trip through JSON [mm, N]
  * @returns {undefined}
  * @equation none, bookkeeping
  * @source none
  * @limits throws when the window or the number of bodies does not fit
  */
 restore(saved){
  /** Reads a stored list. JSON turns typed arrays into objects with numbered keys.
   * @param {object} x - list or such an object [mm, N]
   * @returns {Array} list [mm, N]
   * @equation none, bookkeeping
   * @source none
   * @limits none
   */
  const list=x=>Array.isArray(x)||ArrayBuffer.isView(x)?x:Object.values(x)
  if(list(saved.e).length!==this.e.length||saved.bodies.length!==this.bodies.length||!!saved.cap!==!!this.scalpCap)throw new Error('this snapshot belongs to another window')
  for(const key of ['e','crept','memory','elasticOld','grip','sliding','hold','tipBefore','lastChange','input','inputChange'])this[key].set(list(saved[key]))
  // no time has passed since the shape was in balance
  this.kappa=this.taken=1;this.gone.set(this.crept)
  this.tipKnown=saved.tipKnown;this.report.tipSlipShare=saved.tipSlipShare;this.report.tipForce.set(saved.tipForce);this.report.leashN=saved.leashN;this.report.leashSlipMm=saved.leashSlipMm
  saved.bodies.forEach(({shift,turn},i)=>{this.bodies[i].shift.set(shift);this.bodies[i].turn.set(turn)})
  if(this.scalpCap)this.scalpCap.restore(saved.cap)
  this.stretchForces();this.floorForces();this.pose();this.before.set(this.d);this.keep();this.strainKnown=false
 }
 /** Lays the skin and every neck back where they rest, as a start for the search for a balance.
  * @returns {undefined} no movement, nothing eased and nothing crept; loads, hairs and the gliding scalp stay as they are
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 unwind(){
  for(const key of ['e','crept','memory','elasticOld','grip','sliding','hold','lastChange','inputChange'])this[key].fill(0)
  this.kappa=this.taken=1;this.gone.fill(0);this.tipKnown=false
  for(const {shift,turn,pass} of this.bodies){shift.fill(0);turn.fill(0);turn[0]=1;pass.fill(0)}
  this.stretchForces();this.floorForces();this.pose();this.before.set(this.d);this.keep();this.strainKnown=false
 }
}

/** A neck at rest.
 * @param {object} place - where it is [mm]
 * @param {Array} place.origin - middle of the neck, [x, y, z] [mm]
 * @param {(object|null)} place.bar - stiff first piece of the loc {from, to, radius, stiffness}: ends of its axis, measured from the origin [mm], radius [mm], push per area and squash [N/mm3]; null for none
 * @param {ArrayLike<number>} [place.axis] - direction of the loc, see `Turn` in turn.js; the z axis when left out [none]
 * @param {ArrayLike<number>} [place.out] - direction straight out of the skin under it; that of the loc when left out [none]
 * @returns {object} {origin, bar, lay, shift, turn, force, moment, steady, borne, leash, twist, bow, spring, springForce, pass} and work space of the solver; lay: its lean and winding, steady: the moment is the one of the resting pose, borne: see `bear`, pass: see `tieForces` [mm, none, N, N mm]
 * @equation none, bookkeeping
 * @source PLAN.md section 5
 * @limits none
 */
function neckAt({origin,bar=null,axis,out}){
 const matrix=Float64Array.of(1,0,0,0,1,0,0,0,1)
 return {origin:Array.from(origin),bar,lay:new Turn({axis,out}),shift:new Float64Array(3),turn:Float64Array.of(1,0,0,0),force:[0,0,0],moment:[0,0,0],steady:false,borne:new Float64Array(3),leash:null,twist:null,bow:null,spring:null,springForce:new Float64Array(6),pass:new Float64Array(3),
  matrix,tied:matrix,coil:new Float64Array(9),wind:new Float64Array(3),knot:new Float64Array(7),shiftStart:new Float64Array(3),turnStart:Float64Array.of(1,0,0,0),shiftKept:new Float64Array(3),turnKept:Float64Array.of(1,0,0,0),pull:new Float64Array(3),bend:new Float64Array(9),leashNow:1,leashHard:0}
}

/** Adds a scaled symmetric 3 x 3 block.
 * @param {Float64Array} K - matrix storage [N/mm]
 * @param {number} at - place of the block [none]
 * @param {number} w - scale [none]
 * @param {number} a - entry 11 [N/mm]
 * @param {number} b - entry 12 [N/mm]
 * @param {number} c - entry 13 [N/mm]
 * @param {number} d - entry 22 [N/mm]
 * @param {number} e - entry 23 [N/mm]
 * @param {number} f - entry 33 [N/mm]
 * @returns {undefined} changes K
 * @equation K += w M
 * @source none, linear algebra
 * @limits none
 */
function addBlock(K,at,w,a,b,c,d,e,f){
 K[at]+=w*a;K[at+1]+=w*b;K[at+2]+=w*c;K[at+3]+=w*b;K[at+4]+=w*d;K[at+5]+=w*e;K[at+6]+=w*c;K[at+7]+=w*e;K[at+8]+=w*f
}

/** Smallest principal value of a symmetric 3 x 3 matrix.
 * @param {Float64Array} M - nine entries by rows [N]
 * @returns {number} smallest principal value [N]
 * @equation trigonometric solution of the characteristic equation
 * @source established (Smith 1961)
 * @limits rounding is kept out of acos
 */
function lowestValue(M){
 const mean=(M[0]+M[4]+M[8])/3,a=M[0]-mean,b=M[4]-mean,c=M[8]-mean,off=M[1]**2+M[2]**2+M[5]**2,p=sqrt((a*a+b*b+c*c+2*off)/6)
 if(p<1e-300)return mean
 const det=(a*(b*c-M[5]**2)-M[1]*(M[1]*c-M[5]*M[2])+M[2]*(M[1]*M[5]-b*M[2]))/(2*p**3)
 return mean+2*p*cos(acos(min(1,max(-1,det)))/3+2*PI/3)
}

/** Factor of a small dense positive matrix, in place.
 * @param {Float64Array} A - m x m entries by rows; receives the lower factor [N/mm]
 * @param {number} m - size [none]
 * @returns {boolean} false when the matrix is not positive
 * @equation A = L L^T
 * @source Cholesky (established)
 * @limits none
 */
function cholesky(A,m){
 for(let j=0;j<m;j++){
  let d=A[j*m+j]
  for(let k=0;k<j;k++)d-=A[j*m+k]**2
  if(!(d>1e-14*abs(A[j*m+j])&&d>0))return false
  d=sqrt(d);A[j*m+j]=d
  for(let i=j+1;i<m;i++){let s=A[i*m+j];for(let k=0;k<j;k++)s-=A[i*m+k]*A[j*m+k];A[i*m+j]=s/d}
 }
 return true
}

/** Solves with the factor of cholesky, in place.
 * @param {Float64Array} L - lower factor by rows [N/mm]
 * @param {Float64Array} x - right side; receives the answer [N, mm]
 * @param {number} m - size [none]
 * @returns {undefined} changes x
 * @equation L L^T x = b
 * @source established
 * @limits none
 */
function choleskySolve(L,x,m){
 for(let i=0;i<m;i++){let s=x[i];for(let k=0;k<i;k++)s-=L[i*m+k]*x[k];x[i]=s/L[i*m+i]}
 for(let i=m-1;i>=0;i--){let s=x[i];for(let k=i+1;k<m;k++)s-=L[k*m+i]*x[k];x[i]=s/L[i*m+i]}
}
