// The locs as springy rods. Every loc has a weight, resists bending and twisting, loses
// energy when it bends, keeps its length and touches the skin and the other locs with
// friction. This file moves all of them on by one step of time.
//
// How? A loc is a row of straight pieces. Between two pieces sits a joint that knows its
// natural bend and its natural twist, and answers with a turning load when it is bent away
// from them (discrete elastic rods, Bergou et al. 2008). Weight, inertia, bending and fixed
// lengths of one loc make one band of equations, which is solved in one go. Skin and hand
// (grip.js) are springs in the same band, so nothing ever flies off. Where locs touch each other, the forces
// between them are found for the whole group at once (coupling.js), and every loc gets its share.
//
// The natural bend is worked out backwards. The drawn pose is the pose in which the loc
// hangs at rest, so each joint gets exactly the natural bend with which weight and stiffness
// are in balance there (inverse statics, Derouet-Jourdan et al. 2010 and 2013). So nothing
// moves when time starts to run, and a loc that was pulled comes back by itself.
//
// Near the skin a loc is no rod but a tent of single hairs. That part belongs to the neck of
// the scalp (site.js) and moves with it. The rod starts where the root hairs have joined.
//
// A loc that was cut ends somewhere along its last piece. The part that was cut off is a rod of
// its own without a root: its first piece goes and turns freely (`LooseEnd` in neck.js). It
// falls, slides over the head and the other locs, or hangs in the hand that holds it.
//
// Lengths in mm, forces in N, masses in tonnes (N s2/mm), time in s, places in head axes.
import {constantsOf} from './evidence.js'
import {hairSquare,locStiffness,ownStiffness,ownWeight} from './carry.js'
import {balance,press,push} from './coupling.js'
import {Married} from './married.js'
import {pullOf,slipAt,springOf} from './grip.js'
import {LooseEnd} from './neck.js'
import {afterTurn,quaternionOf} from './turn.js'

const {abs,atan2,ceil,cos,exp,floor,hypot,max,min,round,sin,sqrt,PI}=Math
const fixed=constantsOf()
// Unknowns of a free joint in the band: place x, y, z, twist, tension. A row reaches 13 numbers back.
const wide=5,reach=13,row=reach+1
/** Middle of the head, about which it turns.
 * @type {number[]} x, y, z in head axes [mm]
 * @equation none, a choice of the head model
 * @source `headMiddle` in skin.js
 * @limits none
 */
const middle=[0,8,53]

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {parts: pieces of time in one step of the loc engine [none]; rounds: how often a piece of time is solved again with the new shape and the new contacts [none]; close: a rod that moves less than this in a round is done [mm]; turn: largest turn of a piece in one round [rad]; twist: stiffness against twisting over stiffness against bending [ratio]; fade: how long a bend goes on giving way at damping 1 [s]; sway: share of its speed that a loc loses per second at damping 1 [1/s]; air: drag of the air on a round rod [ratio]; airDensity [t/mm3]; stem: part of a loc that belongs to its neck when the scalp does not say how long it is, on top of the outgrowth [mm]; skin and locs: {stiff: push per dent [N/mm], soft: dent up to which the push starts gently [mm], deep: dent at which the push has doubled [mm]}; slip: way within a piece of time at which friction has reached half of its limit [mm]; between: friction between two locs [ratio]; near: how far around a loc contacts are looked for, on top of its way [mm]; again: a place of a loc that has moved further than this since the skin was read there reads it again, also within a piece of time [mm]; room: way that a loc may move against its neighbours before it is listed again [mm]; ball: pieces of a loc that lie in one ball when near locs are looked for [none]; apart: locs that are further from each other than this are left out until one has moved by a third of it [mm]; guard: distance below which two places are followed within a step [mm]; next: share of its last move that a loc moves in the next round when it touches nothing, its square [1/mm], and share when it touches something [share]; sleep: {way: distance from its place [mm], speed [mm/s], turn: turn of its root [rad], touch: dent by another loc that wakes it [mm], stay: speed below which a loc stays where it is when its clock is stopped [mm/s]}}
 * @equation none, choices
 * @source this file
 * @limits rod-time, rod-rounds, rod-turn, rod-twist, rod-fade, rod-stem, rod-touch, rod-again, rod-slip, rod-sleep
 */
export const choices={parts:2,rounds:8,close:.002,most:32,far:.1,leap:4,calm:2,turn:.7,twist:.7,fade:.0875,sway:4.5,air:1.1,airDensity:1.2e-12,stem:6.6,
 skin:{stiff:2,soft:.1,deep:2},locs:{stiff:.3,soft:.2,deep:2},slip:.002,stick:.05,between:.34,near:1,again:1.5,room:1,ball:6,apart:12,guard:.3,next:[.02,.4,.5],
 root:{fade:3},rest:{give:.2,most:2},sleep:{way:.02,speed:.5,turn:.0035,touch:.02,stay:2}}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'rod-time',where:'Rods.piece, Rod.begin, choices.parts',what:'A step of 1/90 s is worked out in two pieces with the implicit Euler rule.',why:'It stays calm with stiff contacts. Other rules would need thousands of steps per second.',effect:'Swings die down a little faster than the damping says: at two swings per second by 4 % of the critical damping. A tremble of 50 per second is gone after a few steps.',evidence:'derived'},
 {id:'rod-turn',where:'Rod.move, choices.turn',what:'No piece turns by more than 0.7 rad in one round. A longer move is shortened as a whole.',why:'The equations are straight lines around the present shape.',effect:'None on the result, as long as the rounds are enough, see rod-calm. After a very violent jerk the loc arrives one or two steps late.',evidence:'derived'},
 {id:'rod-twist',where:'choices.twist',what:'A loc resists twisting 0.7 times as much as bending.',why:'Nobody has measured it for a loc. 0.7 is the value of a solid round rod that gets thinner under a pull by 0.43 of what it gets longer.',effect:'How far a loc winds up when its root or its tip is turned is a guess.',evidence:'assumption'},
 {id:'rod-fade',where:'Rod.gather, Rods.piece, choices.fade, choices.sway',what:'A bend goes on giving way for 0.0875 s times the damping setting, the bend of the root three times as long, and a loc loses 4.5 times the setting of its speed per second to all the rest. The setting starts at 0.4. The drag of the air comes on top, see rod-air.',why:'How fast a loc stops swinging was never measured. The three numbers are chosen so that a loc of 160 mm that hangs free loses as much in each swing as measured strands of loose hair: 18 cm long, 4 g, each swing e^-1.06 (smooth hair) to e^-1.28 (wavier hair) of the one before. Ponytails of 41 women, dropped against the neck, lose e^-1.47 to e^-1.90 (Bechthold, Schulze zur Wiesche and Wortmann 2018, J. Cosmet. Sci. 69, 335-346, figures 7 and 9). How the loss is shared between root, bend and speed is a guess.',effect:'A free loc swings about three times after a pull, each time 0.28 times as far as before. A loc of 80 mm hardly swings. Whether the matted hairs of a loc lose more or less than loose hair is not known.',evidence:'assumption'},
 {id:'rod-air',where:'Rod.begin, Rods.piece, choices.air, choices.airDensity',what:'The air pushes a loc only across, like a smooth, straight, endless rod: 1.1 times air density x radius x the square of the speed across the loc, per length. A movement along the loc costs nothing. Air that is carried along by other locs, wind and lift are left out.',why:'The drag number of a smooth cylinder is about 1.2 at its highest and 0.9 at its lowest for the speeds and widths of falling and swinging locs (Reynolds numbers of 500 to 2000). Nobody has measured the drag of a loc, whose surface is rough.',effect:'A loc part that falls flat is about 8 % slower after 40 cm than without air. One that falls on its end is not slowed down at all; the friction of the air along it and the push on its end would make it less than 1 % slower.',evidence:'derived'},
 {id:'rod-stem',where:'stiffPart, Rod.constructor, Rods.constructor, choices.stem',what:'The first part of a loc, the outgrowth of the first day and 6.6 mm more, moves as one stiff body with its neck. Its root hairs end there.',why:'There it is still a tent of single hairs. The scalp works them out (site.js, bundle.js).',effect:'The first 16 mm of a loc turn, but do not bend.',evidence:'assumption'},
 {id:'rod-hand',where:'Rods.outside, Rods.handAt, Rods.grip, Rods.slide',what:'A hand holds one point of a loc through a spring: the stretch of the loc between stem and hand and, when the hand holds only hairs of it, those hairs (grip.js). It has no fingers, no width and no weight. A place inside the head is moved out of it. Within a step the hand moves evenly from where it was at the end of the last one, in the first step from where it took the loc. When the pull in the loc before the fingers is larger than the pull behind them by more than the fingers can hold, the loc slips through them towards its tip. It never slips the other way.',why:'The grip of a hand on a loc was measured as a pull at which it slips, not as a shape.',effect:'At 14.8 N a loc that is held 50 mm from its stem lies 2 mm behind the hand. The hand does not stop the loc from turning about the place where it is held. Real fingers hold 10 to 16 mm of it and would bend it less sharply.',evidence:'assumption'},
 {id:'rod-pull',where:'Rods.pass',what:'A loc that a hand turns about itself, and one that has no part that bends, follows its neck. What they do to their root is worked out by the scalp alone, from the place of the hand and the stretch of the loc (index.js, carry.js).',why:'The twist of the loc between hand and root is not yet in the grip of the hand.',effect:'While a hand turns a loc, the push of its bend reaches the root up to 1/30 s late.',evidence:'derived'},
 {id:'rod-touch',where:'Rods.look, Rods.stale, Rods.pair, Rods.meet, Rods.stand, Rods.touch, choices.locs, choices.skin',what:'Locs are round. Two of them push each other apart with 0.3 N per mm of overlap, the skin pushes with 2 N per mm; softer in the first 0.2 and 0.1 mm, and more and more beyond 2 mm. Pieces that could touch are kept in a list. Once per step every loc is looked at that has moved more than 1 mm against its neighbours since it was listed, or three times its way in a step. Places that are nearer than 0.3 mm are followed within a step.',why:'How hard it is to squeeze a loc was never measured.',effect:'Two locs overlap by 0.4 mm in the picture when 0.1 N press them together, and by 1.9 mm at 1 N. A squeezed loc is not drawn flat.',evidence:'assumption'},
 {id:'rod-again',where:'Rods.again, Rods.faced, choices.again',what:'Within a piece of time the skin under a loc is a flat plane at every place that is near it. A place that a round has moved by more than 1.5 mm along this plane gets a new one, and a place that had none is looked at again when it has moved as far. After a move straight into the skin or out of it the plane stays.',why:'A tight loc that is led over a curved head moves by several millimetres in one piece of time. In a pull straight through the head it felt the skin up to 1.8 mm beside the true one with planes that were read only at the start, and up to 0.7 mm with new ones. A new plane after every move to and fro would keep the search from coming to its end.',effect:'For 1/180 s a loc can lie up to 0.7 mm deeper in the skin than the push tells, and up to 1.2 mm at the ear, where the skin bends within a few millimetres. In 399 pulls of 45 locs through the head and across it, on three days, no loc got deeper than 2 mm into the skin as it lay at that moment.',evidence:'derived'},
 {id:'rod-surface',where:'surfaces, widest, Rods.meet',what:'Two straight pieces of locs touch in one place: where their surfaces lie deepest in each other. Pieces are about 5 mm long.',why:'Two round, straight pieces that are not parallel have one such place.',effect:'Two locs that lie side by side carry their push at a few places, one for every piece, and not along a line.',evidence:'derived'},
 {id:'rod-slip',where:'rub, choices.slip, choices.between',what:'Friction between two locs is 0.34 times the push, taken over from the older engine; hair on hair was measured at 0.15 dry and 0.34 wet. On the skin it is the setting locFriction. It grows with the way and has reached half its size after 0.002 mm in 1/180 s.',why:'A loc is rougher than a hair, and nobody has measured by how much. A friction that sticks at once would make resting locs tremble.',effect:'A loc that leans on another creeps down until it falls asleep: by a tenth of a millimetre per second at a fifth of the largest friction, by 0.7 mm per second at two thirds.',evidence:'assumption'},
 {id:'rod-sleep',where:'Rods.doze, Rods.follow, Rods.meet, choices.sleep',what:'A loc that moves slower than 0.5 mm/s and does not change its speed is no longer worked out. It wakes when a hand takes it, when another loc dents it by more than it did at rest and 0.02 mm, when its root moves by more than 0.02 mm in a step or has turned by 0.2 degrees, or when the push on its neck has changed.',why:'Of 134 locs most stand still most of the time.',effect:'A loc within 0.02 mm of its place goes exactly there. One that rests on others, or on skin that still creeps, stops creeping.',evidence:'derived'},
 {id:'rod-rest',where:'Rod.settle, Rods.meet, Rods.stand, Rods.leans',what:'The shape in which the locs hang (hang.js), or in which cases from before drew them, counts as the pose at rest: the natural bend of every joint is the one with which weight and stiffness are in balance there. What touches in that pose carries nothing. Two locs never have to be further apart than they are at rest.',why:'At rest every loc carries its own weight, see `hang-alone` in hang.js.',effect:'When a loc is taken away, the ones that lie on it do not sink. After a change of growth or thickness the locs have another natural bend.',evidence:'assumption'},
 {id:'rod-length',where:'Rod.end, Rod.gather',what:'A loc does not get longer. After every piece of time each piece has exactly its length again. In the grip of a hand its stretch is counted as a part of the hand.',why:'The stretch of a loc was never measured (setting locPull, an assumption). One spring at the hand gives the same pull as a loc that stretches all along.',effect:'At 14.8 N a loc of 150 mm would be about 5 mm longer than it is drawn.',evidence:'assumption'},
 {id:'rod-fold',where:'strain',what:'Two neighbouring pieces can never lie flat on each other. The bending load grows without end before that.',why:'The formula divides by 1 + the cosine of the bend.',effect:'None: pieces of 5 mm of a loc of 8 mm cannot fold in reality either.',evidence:'derived'},
 {id:'rod-rounds',where:'Rods.piece, Rods.choose, choices.rounds, choices.close, choices.next',what:'A piece of time is solved up to eight times, each time with the new shapes and contacts, until no joint would move by more than 0.002 mm in the next round. How far that would be is taken from the last move m: 0.02 m + 0.4 m^2 for a loc that touches nothing, 0.5 m + 0.4 m^2 after the first round for one that touches something, m itself later and for a loc in a hand or with a free neck. A loc that is done is solved again only while one that still moves touches it or has grown together with it; for all others it is a wall.',why:'The equations are straight lines around the present shape. In a hard pull on the full head the second move was 0.5 % of the first in the middle, and less than 3 % in nine of ten cases.',effect:'In about 1 of 200 cases a loc that touches another is up to 0.015 mm off for 1/180 s. In 330 pieces of time of a hard pull none was left with more than 0.03 mm.',evidence:'derived'},
 {id:'rod-calm',where:'Rods.piece, Rod.calmer, choices.most, choices.far, choices.leap, choices.calm',what:'After eight rounds only a loc goes on that would still move by more than 0.1 mm, up to 32 rounds in all. From the third round on a move that turns back on the last one is taken only in part. From the ninth round on a move is at most 4 mm long, and half of that after every four rounds more.',why:'A free end that whips over the head, and two locs that slide across each other, can touch in two places in turn. Full moves would run to and fro between them without end, in one pull by 5 mm.',effect:'In six pulls straight through the head 78 of 432 pieces of time needed more than eight rounds, 18 more than 16, and none was left with a move of more than 0.1 mm. Where the moves had to be made short, a free end is not quite in balance for 1/180 s.',evidence:'derived'},
 {id:'rod-stiffness',where:'Rods.fit, firmness',what:'The stiffness against bending comes from the hairs in the cut, from the thickness of the loc and from the setting locBend (see `locStiffness` in carry.js). The slider of the case multiplies it by 0.34 to 2.8. A wet loc weighs more, and its hairs bend more easily. The slider for the density stands for more hair in a loc of the same size: it makes the loc heavier and stiffer alike.',why:'No one has bent a loc and wrote down the force.',effect:'How far a loc hangs down between two supports, and how fast it swings, are guesses. How a change while physics runs comes into the shape at rest: see `hang-live` in hang.js.',evidence:'assumption'},
 {id:'rod-links',where:'Rods.tie, Rods.wed, Rods.holders, Married',what:'Locs that have grown together are held by the springs of the older engine. They never tear, and they are very soft: on the usual head of three years all springs between two locs together pull with 0.00026 N at most for every millimetre that the two are led apart.',why:'What married locs bear was never measured, and the single hairs that cross from one to the other are not pulled tight yet.',effect:'Two married locs part at the lightest pull and find each other again afterwards. A part that is cut off such a loc sinks by centimetres or falls. Real ones have to be torn or cut apart.',evidence:'assumption'},
 {id:'rod-place',where:'Rods.homeward, Rods.placeOf, Rods.clip, Rods.park, choices.sleep.stay',what:'When the clock of a case that stands still is stopped by something else, a loc faster than 2 mm/s goes to its place in one step. A slower one stays where it is. Locs that were spread by hand stay as if clips held them.',why:'Without time no loc can hang in the air.',effect:'A loc jumps home when a setting is changed in the second after a pull.',evidence:'derived'},
 {id:'rod-answer',where:'Rods.answer',what:'How a held loc answers to a movement of its neck is worked out without the change of its bends on the way, and without the turning arms of the small forces that bend the loc at its stem.',why:'Only the pull in the loc is large.',effect:'The skin looks for its balance with a stiffness of the loc that differs from the true one by up to 3 % for moving the neck and 5 % for turning it (4 pulls of 0.4 to 14.8 N). The loc itself is worked out again right after.',evidence:'derived'},
 {id:'rod-neck',where:'Rod.take, Rod.moveNeck',what:'Only a loc that a hand holds or has held moves its own neck. The roots of all others stand firmly on the skin. Where the hairs of a neck would tip over, the part of their stiffness that is negative is left out for that round.',why:'The 700 root hairs of every loc cannot all be worked out 180 times per second.',effect:'A loc that nobody has held swings a little stiffer than one that was held.',evidence:'derived'},
 {id:'rod-end',where:'Rod.fit, Rods.spotOf, Rods.radiusOf, surfaces, filled',what:'A loc that was cut ends at the exact place of the cut, which lies somewhere along its last piece. The part that was cut off begins there, somewhere along its first piece. Weight, inertia and contact count up to there. Within a piece of about 5 mm the loc is straight.',why:'The joints of a loc keep their places when it is cut, so nothing of its movement is lost.',effect:'None on weight and movement. A cut end bends only at the last joint before it, up to 5 mm away.',evidence:'derived'},
 {id:'rod-loose',where:'Rods.pass, Rods.freed, Rod.release, Rod.take, Rods.piece, Rods.dismiss, LooseEnd',what:'A part that was cut off has no root and may touch everything with its whole length. Only the drag of the air and the loss in its own bending slow it down, not the loss that a hanging loc has on top (see rod-fade). A hand holds it at one place, like a loc.',why:'The loss on top stands for hairs that rub on each other in a loc that swings. A part that falls does not swing about a root.',effect:'A part that swings in a hand swings on longer than a loc on the head.',evidence:'derived'},
 {id:'rod-mend',where:'Rods.mend',what:'When a number of a loc stops being a number, the loc goes back to where it was at the start of the step, without speed. It is counted in `mended`.',why:'One fault must not spread over the whole case.',effect:'The loc stands still for one step.',evidence:'derived'},
]

// ---------------------------------------------------------------- one joint

// What `strain` writes: bend about both directions and twist; how they change with the piece before the joint
// (3 x 3), with the piece behind it (3 x 3), with the twist of the piece before and of the piece behind (3 + 3).
const S=new Float64Array(27)
// Work space: slopes sorted by unknown, direction of a piece before and after a move.
const J=new Float64Array(33),before=[0,0,0],after=[0,0,0]
/** Where the eleven unknowns that bend and twist one joint stand behind the first unknown of that joint: places of three joints, twists of the two pieces between them.
 * @type {number[]} steps in the list of unknowns [none]
 * @equation wide (j + k) + c, k = -1, 0, 1 for the joints, c = 0, 1, 2 for the place and 3 for the twist
 * @source the order of unknowns in `Rod.gather`
 * @limits none
 */
const place=[-5,-4,-3,0,1,2,3,5,6,7,8]
// Slopes of bend, bend and twist by the six numbers of a free neck; ways of a place on it when it shifts by 1 or turns by 1, 3 per number.
const N=new Float64Array(18),P=new Float64Array(18)
// The skin and the stem as two pieces with one joint between them, see `Rod.rooted`.
const ends=new Float64Array(9),sides=new Float64Array(9)
// Stiffness of a spring: xx, xy, yy, xz, yz, zz. Force on a place.
const K=[0,0,0,0,0,0],load=[0,0,0],none=[0,0,0]
// Answers of a rod to pushes on its touching places, and how these places hang on its unknowns, see `Rod.give`.
let columns=new Float64Array(0),answer=new Float64Array(0)
const hooks=[],hook={r:[0,0,0]},turns=new Float64Array(6)

/** Bend and twist of a rod at one joint, and how they change when its neighbours move.
 * @param {Float64Array} x - places of the joints, 3 per joint [mm]
 * @param {Float64Array} m - direction across every piece that turns with its material, 3 per piece; piece k ends at joint k [none]
 * @param {number} k - number of the joint, with a piece on both sides [none]
 * @returns {Float64Array} S, the same list every time: bend about both directions and twist; their slopes by the piece before the joint (3 x 3) and by the piece behind it (3 x 3); by the turn of the piece before and of the piece behind (3 + 3) [none, 1/mm, 1/rad]
 * @equation kb = 2 t x t' / (1 + t.t'); bend1 = kb.(m2 + m2')/2, bend2 = -kb.(m1 + m1')/2, twist = angle from m1, carried from t to t', to m1'; slopes as in the source
 * @source Bergou et al. 2008, equations 1 and 2; slopes: Bergou et al. 2010, appendix; a test compares every slope with small moves
 * @limits rod-fold
 */
export function strain(x,m,k){
 const a=3*k
 let ex=x[a]-x[a-3],ey=x[a+1]-x[a-2],ez=x[a+2]-x[a-1],fx=x[a+3]-x[a],fy=x[a+4]-x[a+1],fz=x[a+5]-x[a+2]
 const e=sqrt(ex*ex+ey*ey+ez*ez),f=sqrt(fx*fx+fy*fy+fz*fz)
 ex/=e;ey/=e;ez/=e;fx/=f;fy/=f;fz/=f
 const px=m[a],py=m[a+1],pz=m[a+2],qx=m[a+3],qy=m[a+4],qz=m[a+5]
 const ux=ey*pz-ez*py,uy=ez*px-ex*pz,uz=ex*py-ey*px,vx=fy*qz-fz*qy,vy=fz*qx-fx*qz,vz=fx*qy-fy*qx
 const dot=ex*fx+ey*fy+ez*fz,open=max(.02,1+dot)
 const cx=ey*fz-ez*fy,cy=ez*fx-ex*fz,cz=ex*fy-ey*fx
 const bx=2*cx/open,by=2*cy/open,bz=2*cz/open,tx=(ex+fx)/open,ty=(ey+fy)/open,tz=(ez+fz)/open
 const ax=(px+qx)/open,ay=(py+qy)/open,az=(pz+qz)/open,wx=(ux+vx)/open,wy=(uy+vy)/open,wz=(uz+vz)/open
 const one=.5*open*(bx*wx+by*wy+bz*wz),two=-.5*open*(bx*ax+by*ay+bz*az)
 S[0]=one;S[1]=two
 // m1 of the piece before, carried round the bend to the piece behind.
 const along=(cx*px+cy*py+cz*pz)/open,rx=dot*px+cy*pz-cz*py+cx*along,ry=dot*py+cz*px-cx*pz+cy*along,rz=dot*pz+cx*py-cy*px+cz*along
 S[2]=atan2((ry*qz-rz*qy)*fx+(rz*qx-rx*qz)*fy+(rx*qy-ry*qx)*fz,rx*qx+ry*qy+rz*qz)
 S[3]=(-one*tx+fy*wz-fz*wy)/e;S[4]=(-one*ty+fz*wx-fx*wz)/e;S[5]=(-one*tz+fx*wy-fy*wx)/e
 S[6]=(-two*tx-fy*az+fz*ay)/e;S[7]=(-two*ty-fz*ax+fx*az)/e;S[8]=(-two*tz-fx*ay+fy*ax)/e
 S[9]=.5*bx/e;S[10]=.5*by/e;S[11]=.5*bz/e
 S[12]=(-one*tx-ey*wz+ez*wy)/f;S[13]=(-one*ty-ez*wx+ex*wz)/f;S[14]=(-one*tz-ex*wy+ey*wx)/f
 S[15]=(-two*tx+ey*az-ez*ay)/f;S[16]=(-two*ty+ez*ax-ex*az)/f;S[17]=(-two*tz+ex*ay-ey*ax)/f
 S[18]=.5*bx/f;S[19]=.5*by/f;S[20]=.5*bz/f
 S[21]=-.5*(bx*px+by*py+bz*pz);S[22]=-.5*(bx*ux+by*uy+bz*uz);S[23]=-1
 S[24]=-.5*(bx*qx+by*qy+bz*qz);S[25]=-.5*(bx*vx+by*vy+bz*vz);S[26]=1
 return S
}

/** Direction of a piece of a rod.
 * @param {Float64Array} x - joints of the rod, 3 per joint [mm]
 * @param {number} i - 3 x number of the piece, named after its outer joint [none]
 * @param {number[]} out - receives the unit vector from its inner to its outer joint [none]
 * @returns {undefined} fills out
 * @equation (x(j) - x(j-1)) / length
 * @source geometry
 * @limits none
 */
function wayFrom(x,i,out){
 const a=x[i]-x[i-3],b=x[i+1]-x[i-2],c=x[i+2]-x[i-1],d=sqrt(a*a+b*b+c*c)
 out[0]=a/d;out[1]=b/d;out[2]=c/d
}

/** Carries the direction across a piece along when the piece turns, and turns it about the piece.
 * @param {Float64Array} m - directions across the pieces, 3 per piece, changed in place [none]
 * @param {number} a - 3 x number of the piece [none]
 * @param {number[]} from - direction of the piece before [none]
 * @param {number[]} to - direction of the piece now [none]
 * @param {number} angle - turn about the piece [rad]
 * @returns {undefined} changes m
 * @equation m' = R(to, angle) P m, P = smallest turn from `from` to `to`
 * @source Bergou et al. 2008, section 4.2 (parallel transport); Rodrigues' formula
 * @limits rod-fold
 */
export function carryAcross(m,a,from,to,angle){
 const [ex,ey,ez]=from,[fx,fy,fz]=to,px=m[a],py=m[a+1],pz=m[a+2]
 const cx=ey*fz-ez*fy,cy=ez*fx-ex*fz,cz=ex*fy-ey*fx,dot=ex*fx+ey*fy+ez*fz,along=(cx*px+cy*py+cz*pz)/max(.02,1+dot)
 let x=dot*px+cy*pz-cz*py+cx*along,y=dot*py+cz*px-cx*pz+cy*along,z=dot*pz+cx*py-cy*px+cz*along
 if(angle){
  const c=cos(angle),s=sin(angle),u=fy*z-fz*y,v=fz*x-fx*z,w=fx*y-fy*x
  x=c*x+s*u;y=c*y+s*v;z=c*z+s*w
 }
 // Rounding must not let it lean or shrink over thousands of steps.
 const lean=x*fx+y*fy+z*fz
 x-=lean*fx;y-=lean*fy;z-=lean*fz
 const size=sqrt(x*x+y*y+z*z)
 m[a]=x/size;m[a+1]=y/size;m[a+2]=z/size
}

/** Solves four equations with four unknowns.
 * @param {number[][]} A - four rows of five numbers, the last one is the right side; used up [none]
 * @returns {number[]} the four unknowns [none]
 * @equation A x = b by elimination, largest number first
 * @source linear algebra (Gauss)
 * @limits none
 */
function four(A){
 for(let c=0;c<4;c++){
  let best=c
  for(let r=c+1;r<4;r++)if(abs(A[r][c])>abs(A[best][c]))best=r
  const top=A[best];A[best]=A[c];A[c]=top
  for(let r=c+1;r<4;r++){const f=A[r][c]/top[c];for(let k=c;k<5;k++)A[r][k]-=f*top[k]}
 }
 const x=[0,0,0,0]
 for(let r=3;r>=0;r--){let sum=A[r][4];for(let k=r+1;k<4;k++)sum-=A[r][k]*x[k];x[r]=sum/A[r][r]}
 return x
}

/** Factors a band of equations.
 * @param {Float64Array} A - rows of 14 numbers: the number on the diagonal and the 13 to its left, nearest first; becomes L and D [none]
 * @param {number} count - number of equations [none]
 * @returns {undefined} changes A
 * @equation A = L D L^T without exchanging rows; the places have positive numbers on the diagonal, the lengths negative ones
 * @source linear algebra; such systems can be factored in any order (Vanderbei 1995, symmetric quasi-definite matrices)
 * @limits none
 */
function factor(A,count){
 for(let i=0;i<count;i++){
  const p=i*row,from=max(0,i-reach) // not a limit: the band starts at the first equation
  for(let j=from;j<i;j++){
   const q=j*row,start=max(from,j-reach) // not a limit: as above
   let sum=A[p+i-j]
   for(let k=start;k<j;k++)sum-=A[p+i-k]*A[q+j-k]
   A[p+i-j]=sum
  }
  let sum=A[p]
  for(let j=from;j<i;j++){const u=A[p+i-j],l=u/A[j*row];sum-=u*l;A[p+i-j]=l}
  A[p]=sum
 }
}
/** Solves a factored band of equations.
 * @param {Float64Array} A - result of `factor` [none]
 * @param {Float64Array} b - right side; becomes the solution [none]
 * @param {number} count - number of equations [none]
 * @param {number} from - first equation with a right side that is not 0 [none]
 * @param {number} to - first equation whose solution is asked for; those before it stay unsolved [none]
 * @returns {undefined} changes b
 * @equation L y = b, D z = y, L^T x = z
 * @source linear algebra
 * @limits none
 */
function solve(A,b,count,from=0,to=0){
 for(let i=from;i<count;i++){let sum=b[i];for(let j=max(from,i-reach);j<i;j++)sum-=A[i*row+i-j]*b[j];b[i]=sum} // not a limit: the band starts at the first equation
 for(let i=count-1;i>=to;i--){
  let sum=b[i]/A[i*row]
  for(let j=min(count-1,i+reach);j>i;j--)sum-=A[j*row+j-i]*b[j] // not a limit: the band ends at the last equation
  b[i]=sum
 }
}

/** Solves a factored band of equations for three right sides at once.
 * @param {Float64Array} A - result of `factor` [none]
 * @param {Float64Array} b - right sides, three numbers per equation; become the solutions [none]
 * @param {number} count - number of equations [none]
 * @param {number} from - first equation with a right side that is not 0 [none]
 * @param {number} to - first equation whose solution is asked for; those before it stay unsolved [none]
 * @returns {undefined} changes b
 * @equation as `solve`
 * @source linear algebra
 * @limits none
 */
function solveThree(A,b,count,from,to=0){
 for(let i=from;i<count;i++){
  const p=i*(row+1),q=3*i
  let u=b[q],v=b[q+1],w=b[q+2]
  for(let j=max(from,i-reach);j<i;j++){const l=A[p-j],r=3*j;u-=l*b[r];v-=l*b[r+1];w-=l*b[r+2]} // not a limit: the band starts at the first equation
  b[q]=u;b[q+1]=v;b[q+2]=w
 }
 for(let i=count-1;i>=to;i--){
  const q=3*i,d=1/A[i*row]
  let u=b[q]*d,v=b[q+1]*d,w=b[q+2]*d
  for(let j=min(count-1,i+reach);j>i;j--){const l=A[j*row+j-i],r=3*j;u-=l*b[r];v-=l*b[r+1];w-=l*b[r+2]} // not a limit: the band ends at the last equation
  b[q]=u;b[q+1]=v;b[q+2]=w
 }
}

/** Factors six equations of a stiffness that has to be positive.
 * @param {Float64Array} S - 6 x 6 numbers by rows, symmetric; becomes L and D [none]
 * @returns {boolean} false when the stiffness is not positive; S is then spoilt [none]
 * @equation S = L D L^T
 * @source linear algebra
 * @limits none
 */
function factorSix(S){
 for(let i=0;i<6;i++){
  for(let j=0;j<i;j++){let sum=S[6*i+j];for(let k=0;k<j;k++)sum-=S[6*i+k]*S[6*j+k]*S[7*k];S[6*i+j]=sum/S[7*j]}
  for(let k=0;k<i;k++)S[7*i]-=S[6*i+k]**2*S[7*k]
  if(!(S[7*i]>0))return false
 }
 return true
}
/** Solves six factored equations.
 * @param {Float64Array} S - result of `factorSix` [none]
 * @param {Float64Array} b - right side; becomes the solution [none]
 * @returns {undefined} changes b
 * @equation L y = b, D z = y, L^T x = z
 * @source linear algebra
 * @limits none
 */
function solveSix(S,b){
 for(let i=0;i<6;i++)for(let j=0;j<i;j++)b[i]-=S[6*i+j]*b[j]
 for(let i=5;i>=0;i--){b[i]/=S[7*i];for(let j=i+1;j<6;j++)b[i]-=S[6*j+i]*b[j]}
}

// ---------------------------------------------------------------- one loc

/** The joint of a stem about which it turns on its root hairs.
 * @param {ArrayLike<number>} long - length of the piece before every joint [mm]
 * @param {number} stem - number of the last joint of the stem [none]
 * @param {number} at - how far up the stem that point lies, see `rootHold` in carry.js [mm]
 * @returns {number} number of the joint [none]
 * @equation the joint nearest to `at`, but below the last one of the stem
 * @source this file
 * @limits rod-root
 */
export function pinOf(long,stem,at){
 let pin=0,arc=0
 while(pin<stem-1&&arc+long[pin+1]/2<=at)arc+=long[++pin]
 return pin
}

/** First part of a loc, which moves with its neck as one stiff body.
 * @param {number[][]} rest - points of the loc at rest [mm]
 * @param {number} stemMm - length that belongs to the neck [mm]
 * @returns {object} {stem: number of its last joint [none], arc: its length [mm]}
 * @equation it ends at the joint nearest to `stemMm`, but behind the first piece
 * @source this file
 * @limits rod-stem
 */
export function stiffPart(rest,stemMm){
 const n=rest.length-1
 /** Length of one piece.
  * @param {number} j - its outer joint [none]
  * @returns {number} length [mm]
  * @equation distance of two neighbouring points
  * @source geometry
  * @limits none
  */
 const long=j=>sqrt((rest[j][0]-rest[j-1][0])**2+(rest[j][1]-rest[j-1][1])**2+(rest[j][2]-rest[j-1][2])**2)
 let stem=1,arc=long(1)
 while(stem<n&&arc+long(stem+1)/2<=stemMm)arc+=long(++stem)
 return {stem,arc}
}

/** One loc as a rod. */
export class Rod{
 /** Makes the rod of a loc in its resting pose. `fit` gives it weight and stiffness.
  * @param {object} strand - guide: id, L, line, rest, r, radii [mm]; of a loc that was cut also ends: shares of the first and of the last piece where it begins and ends [share], drawn: the pose in which it touched its neighbours before the cut [mm], loose: true for a part without a root [none]
  * @param {number} stemMm - length that belongs to the neck of the scalp [mm]
  * @returns {Rod} the loc at rest, still without weight and stiffness
  * @equation see `stiffPart` for the stem; the stem of a part without a root is its first piece
  * @source this file
  * @limits rod-stem, rod-end, rod-loose
  */
 constructor(strand,stemMm){
  const rest=strand.rest??strand.line,n=rest.length-1,size=3*(n+1),[first,last]=strand.ends??[0,1] // not a limit: a guide without a resting pose is at rest, and a loc that was never cut fills its pieces
  this.id=strand.id;this.strand=strand;this.n=n
  // Only a loc that was cut begins or ends in the middle of a piece. loose: it has no root.
  this.first=first;this.last=last;this.cut=first>0||last<1;this.loose=!!strand.loose;this.tail=null;this.spin=0
  // Joints at rest, now, at the start of a piece of time and where inertia would take them; speed in the room.
  this.rest=new Float64Array(size);this.x=new Float64Array(size);this.o=new Float64Array(size);this.goal=new Float64Array(size);this.v=new Float64Array(size)
  // Per piece, named after its outer joint: length, pull, direction across it at rest and now. Per joint: radius, mass, stiffness.
  this.long=new Float64Array(n+1);this.pull=new Float64Array(n+1);this.home=new Float64Array(size);this.across=new Float64Array(size)
  this.r=new Float64Array(n+1);this.mass=new Float64Array(n+1);this.stiff=new Float64Array(n+1)
  // Bend about both directions and twist of every joint: natural, and at the start of a piece of time.
  this.own=new Float64Array(size);this.was=new Float64Array(size)
  for(let j=0;j<=n;j++){
   this.r[j]=(strand.radii?.[j]??strand.r)*(strand.part?.wide[j+(strand.skip??0)]??1) // not a limit: guides of old cases have one radius, and a loc by itself is no part of a wider body
   for(let c=0;c<3;c++)this.rest[3*j+c]=rest[j][c]
   if(j)this.long[j]=sqrt((rest[j][0]-rest[j-1][0])**2+(rest[j][1]-rest[j-1][1])**2+(rest[j][2]-rest[j-1][2])**2)
  }
  // The pose in which what touches carries nothing. For a loc that was cut it is the one from before the cut.
  this.drawn=strand.drawn?Float64Array.from(strand.drawn.flat()):this.rest
  const stem=this.loose?1:stiffPart(rest,stemMm).stem
  // lead: first joint with unknowns of its own, free: how many of them there are. Both depend on whether the stem turns on its root hairs, see `swing`.
  this.stem=stem;this.roots=null;this.swings=false;this.lead=stem+1;this.free=n-stem
  this.band=new Float64Array(wide*this.free*row);this.side=new Float64Array(wide*this.free)
  // A stem that turns on its root hairs. pin: the joint about which it turns, arm: its length from there, along: where each of its joints lies on this length, 0 for those that stand still. What it stands on, at rest and now: the place of the pin, the way in which the root hairs would hold the stem without any load, and a direction across that.
  // solid: above this joint it is a body that other bodies can touch, below it a tent of single hairs.
  this.pin=0;this.arm=0;this.solid=this.loose?0:stem;this.along=new Float64Array(stem+1);this.stance=new Float64Array(9);this.foot=new Float64Array(9)
  // A free neck: its movement, how it is tied to the first rows of the band, and its own six equations.
  this.neck=null;this.shift=new Float64Array(3);this.turn=Float64Array.of(1,0,0,0);this.matrix=new Float64Array(9);this.middle=new Float64Array(3);this.extra=new Float64Array(6)
  this.edge=new Float64Array(60);this.core=new Float64Array(36);this.hold=new Float64Array(36);this.load=new Float64Array(6);this.push=new Float64Array(6);this.gives=new Float64Array(6);this.six=null;this.root=new Float64Array(36)
  // path: no joint has moved further than this since the rod was made. worked: are its equations solved? bound: are they solved together with those of locs that it has grown into, see married.js? went, took: the move that the last round asked for, and how much of it was taken, see `calmer`.
  this.path=0;this.worked=this.bound=false;this.went=new Float64Array(3*this.free);this.took=1
  this.x.set(this.rest)
  this.frame(this.home);this.across.set(this.home)
 }
 /** Stands the loc on its root hairs. From now on its stem can turn about one of its points, like one more joint of the rod: on one side of it is the skin, on the other the stem.
  * @param {object} roots - how firmly its root hairs hold it, see `rootHold` in carry.js [see below]
  * @param {number} roots.at - how far up the stem the point lies about which they let it turn [mm]
  * @param {number} roots.tip - against falling over to a side [N mm/rad]
  * @param {number} roots.spin - against a turn about itself [N mm/rad]
  * @returns {boolean} false for a loc whose stem is bent above this point at rest: it stands still [none]
  * @equation place of joint j of the stem = pin + along(j) (last joint - pin), along = length from the pin up to it / length of the stem above the pin
  * @source this file
  * @limits rod-root
  */
 plant(roots){
  const {stem,long,along,rest,home,stance}=this,a=3*stem,pin=pinOf(long,stem,roots.at),f=3*pin
  this.pin=pin;this.arm=0
  for(let j=pin+1;j<=stem;j++)along[j]=this.arm+=long[j]
  for(let j=pin+1;j<=stem;j++)along[j]/=this.arm
  for(let j=pin+1;j<stem;j++)for(let c=0;c<3;c++)if(abs(rest[3*j+c]-rest[f+c]-along[j]*(rest[a+c]-rest[f+c]))>1e-6*this.arm)return false // not a limit: room for rounding
  // Half-way up from there the hairs have become a body.
  let foot=this.arm/2
  for(let j=1;j<=pin;j++)foot+=long[j]
  this.solid=pinOf(long,stem,foot)
  // One more joint with unknowns of its own.
  const most=this.n-stem+1
  this.roots=roots;this.space=[new Float64Array(wide*most*row),new Float64Array(wide*most),new Float64Array(3*most)]
  wayFrom(rest,a,before)
  for(let c=0;c<3;c++){stance[c]=rest[f+c];stance[3+c]=before[c];stance[6+c]=home[a+c]}
  this.foot.set(stance)
  return true
 }
 /** Says who moves the stem: the root hairs on which it turns, or the neck and the skin.
  * @param {boolean} on - true lets it turn on its root hairs; then its last joint has unknowns of its own [none]
  * @returns {undefined} sets swings, lead and free, and makes the lists of the equations as long as there are unknowns
  * @equation none, bookkeeping
  * @source this file
  * @limits rod-root
  */
 swing(on){
  this.swings=on&&!!this.roots;this.lead=this.swings?this.stem:this.stem+1;this.free=this.n-this.lead+1
  if(!this.roots)return
  const {free,space:[band,side,went]}=this
  this.band=band.subarray(0,wide*free*row);this.side=side.subarray(0,wide*free);this.went=went.subarray(0,3*free)
 }
 /** Where a place of the stem lies along it.
  * @param {number} j - piece of the stem, named after its outer joint [none]
  * @param {number} s - share along this piece [share]
  * @returns {number} share along the whole stem: it moves by this part of the way of the last joint of the stem [share]
  * @equation along(j-1) + s (along(j) - along(j-1))
  * @source geometry
  * @limits none
  */
 partAt(j,s){const {along}=this;return along[j-1]+s*(along[j]-along[j-1])}
 /** Puts the inner joints of a stem that turns on the straight line to its last joint.
  * @returns {undefined} changes x and across
  * @equation see `plant`
  * @source geometry
  * @limits none
  */
 align(){
  const {x,across,stem,pin,along}=this,a=3*stem,f=3*pin
  for(let j=pin+1,i=f+3;j<stem;j++,i+=3)for(let c=0;c<3;c++){x[i+c]=x[f+c]+along[j]*(x[a+c]-x[f+c]);across[i+c]=across[a+c]}
 }
 /** Puts the joints up to the pin where the skin has them.
  * @returns {undefined} changes x
  * @equation the pin stands on its foot; the joints below it keep their place beside it, seen in the three directions of the foot
  * @source geometry
  * @limits rod-root
  */
 socket(){
  const {x,rest,stance:A,foot:B,pin}=this
  for(let j=0,i=0;j<=pin;j++,i+=3){
   const u=rest[i]-A[0],v=rest[i+1]-A[1],w=rest[i+2]-A[2],out=u*A[3]+v*A[4]+w*A[5],over=u*A[6]+v*A[7]+w*A[8]
   const third=u*(A[4]*A[8]-A[5]*A[7])+v*(A[5]*A[6]-A[3]*A[8])+w*(A[3]*A[7]-A[4]*A[6])
   x[i]=B[0]+out*B[3]+over*B[6]+third*(B[4]*B[8]-B[5]*B[7])
   x[i+1]=B[1]+out*B[4]+over*B[7]+third*(B[5]*B[6]-B[3]*B[8])
   x[i+2]=B[2]+out*B[5]+over*B[8]+third*(B[3]*B[7]-B[4]*B[6])
  }
 }
 /** Bend and twist of the root: how the stem stands against the way in which its root hairs would hold it.
  * @param {Float64Array} x - pose of the loc, 3 per joint [mm]
  * @param {Float64Array} across - directions across its pieces [none]
  * @param {Float64Array} foot - what it stands on, see `foot` in the constructor [mm, none]
  * @returns {Float64Array} S, see `strain` [as there]
  * @equation as at every other joint, with the way out of the skin as the piece before it and the stem above the pin as the piece behind it
  * @source this file
  * @limits rod-root
  */
 rooted(x,across,foot){
  const a=3*this.stem,f=3*this.pin
  for(let c=0;c<3;c++){ends[c]=-foot[3+c];ends[6+c]=x[a+c]-x[f+c];sides[3+c]=foot[6+c];sides[6+c]=across[a+c]}
  return strain(ends,sides,1)
 }
 /** Gives the rod its weight and its stiffness, and the natural bend that keeps it in its resting pose.
  * @param {number} density - density of the loc, water included [kg/m3]
  * @param {number} weight - pull of the earth for which the resting pose was made [m/s2]
  * @param {Function} bending - bending stiffness for a radius, bending(radius) [mm, N mm2]
  * @param {(Function|null)} ownWeight - result of `ownWeight` in carry.js for a loc that knows its hairs, null for one that is known by its thickness [kg/mm]
  * @param {(Function|null)} ownStiffness - same, `ownStiffness` [N mm2]
  * @param {(Float64Array|null)} support - what something else carries at every joint of the resting pose, 3 per joint; null when the loc carries all of its weight itself [N]
  * @returns {undefined} fills mass, stiff, own, drag: weight per length over radius, for the air, null for a loc known by its thickness [t/mm2], and weighs: weight [N] and weight x place, side to side and front to back [N mm]
  * @equation half of the mass of a piece hangs on each of its joints; of a piece that is there from share a to share b: b - a of its mass, (a + b) / 2 of that on the outer joint, so that weight and middle are right; stiffness of a joint = B / length that bends there
  * @source discrete elastic rods, Bergou et al. 2008, section 4.1; centre of mass of a piece that is cut
  * @limits rod-rest, rod-end; throws RangeError for a loc whose weight or stiffness is no number: a search with it would never come to an end
  */
 fit(density,weight,bending,ownWeight=null,ownStiffness=null,support=null){
  const {n,stem,r,long,mass,stiff,first,last,loose}=this,whole=new Float64Array(n+1)
  mass.fill(0)
  for(let j=1;j<=n;j++){
   const half=ownWeight?ownWeight(j)*long[j]*.5e-3:PI*((r[j]+r[j-1])/2)**2*long[j]*density*.5e-12,a=j===1?first:0,b=j===n?last:1
   whole[j]+=half;whole[j-1]+=half
   if(a===0&&b===1){mass[j]+=half;mass[j-1]+=half;continue}
   const part=2*half*(b-a),outer=(a+b)/2
   mass[j]+=part*outer;mass[j-1]+=part*(1-outer)
  }
  this.drag=ownWeight?whole.map((m,j)=>r[j]>0?m/(((j?long[j]:0)+(j<n?long[j+1]:0))/2)/r[j]:Infinity):null // not a limit: a joint without width has no air around it
  // Weight of the resting pose and its moment about the middle of the head axes.
  const down=weight*1000,own=this.weighs=[0,0,0]
  for(let j=0;j<=n;j++){own[0]+=mass[j]*down;own[1]+=mass[j]*down*this.rest[3*j];own[2]+=mass[j]*down*this.rest[3*j+1]}
  for(let k=stem;k<n;k++)stiff[k]=(ownStiffness?ownStiffness(k):bending(r[k]))/(k===stem&&!loose?long[k+1]/2:(long[k]+long[k+1])/2)
  if(!mass.every(m=>m>=0&&m<Infinity))throw RangeError(`The weight of loc ${this.id} is not a number.`)
  if(this.roots)stiff[0]=this.roots.tip
  if(!stiff.subarray(stem,n).every(b=>b>=0&&b<Infinity)||!(stiff[0]>=0&&stiff[0]<Infinity))throw RangeError(`The stiffness of loc ${this.id} is not a number.`)
  this.settle(weight,support)
 }
 /** Gives every piece a direction across it that does not twist about the rod.
  * @param {Float64Array} m - receives the directions, 3 per piece [none]
  * @returns {undefined} fills m for the pose x
  * @equation the first direction is square to the first piece, every next one is carried round the bend
  * @source Bishop 1975, a frame without twist
  * @limits none
  */
 frame(m){
  const {x,n}=this,from=[0,0,0],to=[0,0,0]
  for(let j=1;j<=n;j++){
   const a=3*j,dx=x[a]-x[a-3],dy=x[a+1]-x[a-2],dz=x[a+2]-x[a-1],d=sqrt(dx*dx+dy*dy+dz*dz)
   to[0]=dx/d;to[1]=dy/d;to[2]=dz/d
   if(j===1){
    const side=abs(to[0])<.8?[1,0,0]:[0,1,0],lean=side[0]*to[0]+side[1]*to[1]
    for(let c=0;c<3;c++)m[a+c]=side[c]-lean*to[c]
    carryAcross(m,a,to,to,0)
   }else{for(let c=0;c<3;c++)m[a+c]=m[a-3+c];carryAcross(m,a,from,to,0)}
   from[0]=to[0];from[1]=to[1];from[2]=to[2]
  }
 }
 /** Finds the natural bend and twist with which the resting pose is in balance under the weight of the loc.
  * @param {number} weight - pull of the earth, straight down in head axes [m/s2]
  * @param {(Float64Array|null)} support - see `fit` [N]
  * @returns {undefined} fills own
  * @equation from the tip to the root, for every piece s: H(s-1)^T c(s-1) + E(s)^T c(s) + tension t = weight of everything beyond, and no turning load about the piece; natural = bend - c / stiffness
  * @source Derouet-Jourdan et al. 2010 and 2013 (inverse statics); written here for the joints of Bergou et al. 2008
  * @limits rod-rest
  */
 settle(weight,support=null){
  const {rest:x,n,stem,own,mass,stiff}=this,all=[0,0,0]
  let c=[0,0,0],E=null
  for(let s=n;s>stem;s--){
   all[2]-=mass[s]*weight*1000
   if(support)for(let q=0;q<3;q++)all[q]+=support[3*s+q]
   const right=[...all,0],a=3*s
   if(E)for(let i=0;i<3;i++){for(let q=0;q<3;q++)right[q]-=E[3*i+q]*c[i];right[3]-=E[9+i]*c[i]}
   strain(x,this.home,s-1)
   const dx=x[a]-x[a-3],dy=x[a+1]-x[a-2],dz=x[a+2]-x[a-1],d=sqrt(dx*dx+dy*dy+dz*dz)
   const [one,two,three]=four([
    [S[12],S[15],S[18],dx/d,right[0]],[S[13],S[16],S[19],dy/d,right[1]],[S[14],S[17],S[20],dz/d,right[2]],[S[24],S[25],S[26],0,right[3]]])
   c=[one,two,three]
   const b=3*(s-1),k=stiff[s-1]
   own[b]=S[0]-one/k;own[b+1]=S[1]-two/k;own[b+2]=S[2]-three/(k*choices.twist)
   E=Array.from(S.subarray(3,12)).concat(S[21],S[22],S[23])
  }
  if(!this.roots)return
  // The root: the stem is one straight piece, and its inner joints hang on its two ends.
  const {roots,arm,long,along,home,stance}=this,a=3*stem,thin=long[stem]/arm
  for(let j=1;j<=stem;j++){all[2]-=along[j]*mass[j]*weight*1000;if(support)for(let q=0;q<3;q++)all[q]+=along[j]*support[3*j+q]}
  const right=[...all,0]
  if(E)for(let i=0;i<3;i++){for(let q=0;q<3;q++)right[q]-=thin*E[3*i+q]*c[i];right[3]-=E[9+i]*c[i]}
  wayFrom(x,a,before);this.rooted(x,home,stance)
  const [one,two,three]=four([
   [S[12],S[15],S[18],before[0],right[0]],[S[13],S[16],S[19],before[1],right[1]],[S[14],S[17],S[20],before[2],right[2]],[S[24],S[25],S[26],0,right[3]]])
  own[0]=S[0]-one/roots.tip;own[1]=S[1]-two/roots.tip;own[2]=S[2]-three/roots.spin
 }
 /** Lets the loc move its neck by itself: the stem turns and shifts as one body on its root hairs.
  * @param {object} neck - the neck, see neck.js [none]
  * @returns {undefined} fills neck, shift, turn, matrix, middle and extra, puts the stem in place
  * @equation extra = load of the resting loc as the scalp counts it - (weight of the rod at rest + what carries it then), so that both are in balance in the same pose; 0 for a part without a root
  * @source this file
  * @limits rod-neck
  */
 take(neck){
  const {shift,turn,extra}=this
  this.neck=neck;this.swing(false);this.six??=new Float64Array(6*wide*this.free)
  shift.set(neck.shift);turn.set(neck.turn)
  if(!this.loose){
   const {weighs:[W,X,Y],support:f,rest:p,n}=this,{origin,rest:{force,moment}}=neck
   for(let c=0;c<3;c++){extra[c]=force[c];extra[3+c]=moment[c]}
   extra[2]+=W;extra[3]+=Y-origin[1]*W;extra[4]-=X-origin[0]*W
   if(f)for(let i=0;i<=3*n;i+=3){
    const x=p[i]-origin[0],y=p[i+1]-origin[1],z=p[i+2]-origin[2],u=f[i],v=f[i+1],w=f[i+2]
    extra[0]-=u;extra[1]-=v;extra[2]-=w;extra[3]-=y*w-z*v;extra[4]-=z*u-x*w;extra[5]-=x*v-y*u
   }
  }
  this.stand()
 }
 /** Takes the first piece of a part without a root as the stiff body that goes and turns freely, from where the part lies now.
  * @returns {LooseEnd} the free end, see neck.js
  * @equation turn = (direction, across, their cross product) now x the same at rest, transposed; inertia about itself = sum m r^2 / 2
  * @source geometry; inertia of a round rod about its own axis
  * @limits rod-loose, neck-spin
  */
 release(){
  const {x,rest,across,home,mass,r,n}=this,M=new Float64Array(9),axes=[]
  let inertia=0
  for(let j=0;j<=n;j++)inertia+=mass[j]*r[j]**2/2
  for(const [p,m] of [[rest,home],[x,across]]){
   const t=[0,0,0],s=[m[3],m[4],m[5]]
   wayFrom(p,3,t)
   axes.push([t,s,[t[1]*s[2]-t[2]*s[1],t[2]*s[0]-t[0]*s[2],t[0]*s[1]-t[1]*s[0]]])
  }
  const [A,B]=axes
  for(let i=0;i<3;i++)for(let c=0;c<3;c++)M[3*i+c]=B[0][i]*A[0][c]+B[1][i]*A[1][c]+B[2][i]*A[2][c]
  return new LooseEnd({origin:rest.subarray(0,3),axis:A[0],shift:[x[0]-rest[0],x[1]-rest[1],x[2]-rest[2]],turn:quaternionOf(M),inertia,spin:this.spin})
 }
 /** Puts the joints of the stem where the neck has them.
  * @returns {undefined} fills matrix and middle, moves the stem
  * @equation x = origin + shift + matrix (x at rest - origin)
  * @source geometry
  * @limits none
  */
 stand(){
  const {x,rest,across,home,stem,shift,turn:[w,a,b,c],matrix:M,middle:m,neck:{origin:o}}=this
  M[0]=1-2*(b*b+c*c);M[1]=2*(a*b-w*c);M[2]=2*(a*c+w*b);M[3]=2*(a*b+w*c);M[4]=1-2*(a*a+c*c);M[5]=2*(b*c-w*a);M[6]=2*(a*c-w*b);M[7]=2*(b*c+w*a);M[8]=1-2*(a*a+b*b)
  for(let k=0;k<3;k++)m[k]=o[k]+shift[k]
  for(let j=0;j<=stem;j++){
   const i=3*j,p=rest[i]-o[0],q=rest[i+1]-o[1],r=rest[i+2]-o[2]
   for(let k=0;k<3;k++){x[i+k]=m[k]+M[3*k]*p+M[3*k+1]*q+M[3*k+2]*r;if(j)across[i+k]=M[3*k]*home[i]+M[3*k+1]*home[i+1]+M[3*k+2]*home[i+2]}
  }
 }
 /** Adds a force on a place of the free neck, and how it changes when the neck moves.
  * @param {number} x - the place, from the middle of the neck where that is now [mm]
  * @param {number} y - same, second number [mm]
  * @param {number} z - same, third number [mm]
  * @param {number[]} f - force on it [N]
  * @param {number[]} K - stiffness: xx, xy, yy, xz, yz, zz [N/mm]
  * @param {number} share - share of force and stiffness that counts; the stiffness gets it twice [share]
  * @param {number} next - share of the same spring on the joint behind the stem, 0 for none [share]
  * @returns {undefined} changes load, core and edge
  * @equation load += (f, r x f); core += P^T K P with P = (1, -[r]), so that a place moves by shift + turn x r; edge += K P for the joint behind the stem
  * @source statics
  * @limits none
  */
 bear(x,y,z,f,K,share=1,next=0){
  const {load:b,core:A,edge:E}=this
  P.fill(0);P[0]=P[4]=P[8]=1;P[10]=-z;P[11]=y;P[12]=z;P[14]=-x;P[15]=-y;P[16]=x
  for(let a=0;a<6;a++){
   const p=P[3*a],q=P[3*a+1],r=P[3*a+2],u=K[0]*p+K[1]*q+K[3]*r,v=K[1]*p+K[2]*q+K[4]*r,w=K[3]*p+K[4]*q+K[5]*r
   b[a]+=share*(p*f[0]+q*f[1]+r*f[2])
   for(let c=0;c<=a;c++)A[6*a+c]+=share*share*(P[3*c]*u+P[3*c+1]*v+P[3*c+2]*w)
   if(next){const s=share*next;E[a]+=s*u;E[6+a]+=s*v;E[12+a]+=s*w}
  }
 }
 /** Starts a piece of time: remembers the pose, says where every joint would go without any force from the loc itself, and moves the loc to where it would be with the speed that it has. From there one solve is mostly enough.
  * @param {number} dt - length of the piece of time [s]
  * @param {number[]} weight - pull of the earth in head axes [mm/s2]
  * @param {object} head - {from, to}: head at the start and at the end of the piece of time, {matrix, origin} [none, mm]
  * @param {number} sway - share of the speed that the hairs take per second, because they rub on each other in a loc that swings [1/s]
  * @param {Function} drag - share of the speed across the loc that the air takes per second, drag(speed across, radius, weight per length over radius where it is known) [mm/s, mm, t/mm2]
  * @param {(Float64Array|null)} stem - places of the joints of the stem at the end of it, 3 per joint from the root; null when they do not move [mm]
  * @param {(Float64Array|null)} edge - direction across the last piece of the stem at the end of it; null when it does not turn [none]
  * @param {(Float64Array|null)} foot - for a stem that turns on its root hairs: what it stands on at the end of it, see `plant`; null when that does not move [mm, none]
  * @returns {undefined} fills o, was and goal, moves the stem and the rod
  * @equation goal = x + v dt + g dt^2, start of the search = x + v dt, both seen from the head at the end; v = exp(-sway dt) (v along the loc + exp(-drag dt) v across it); the first piece of a part without a root starts from there as well, as far as a stiff piece can
  * @source Newton's law, implicit Euler; the air pushes a long cylinder only across, by the part of the speed across it (independence principle, see Pierson, Kharrouba and Magnaudet 2021, arXiv 2103.07385, introduction: holds from 45 degrees between the cylinder and its way on)
  * @limits rod-time, rod-air
  */
 begin(dt,weight,head,sway,drag,stem=null,edge=null,foot=null){
  const {x,o,v,n,goal,was,across,lead,swings}=this,{from,to}=head,M=from.matrix,N=to.matrix,a=from.origin,b=to.origin,same=from===to,calm=exp(-sway*dt)*dt
  o.set(x)
  for(let k=this.stem;k<n;k++){strain(x,across,k);was[3*k]=S[0];was[3*k+1]=S[1];was[3*k+2]=S[2]}
  if(swings){
   this.rooted(x,across,this.foot);was[0]=S[0];was[1]=S[1];was[2]=S[2]
   if(foot){this.foot.set(foot);this.socket()}
  }
  if(this.neck)this.neck.begin(dt,this.extra)
  for(let j=this.neck?0:swings?1:lead;j<=n;j++){
   const i=3*j,e=3*min(n,j+1),f=3*max(0,j-1),ux=o[e]-o[f],uy=o[e+1]-o[f+1],uz=o[e+2]-o[f+2] // not a limit: at its ends a loc points as its last piece does
   const wx=M[0]*ux+M[1]*uy+M[2]*uz,wy=M[3]*ux+M[4]*uy+M[5]*uz,wz=M[6]*ux+M[7]*uy+M[8]*uz,along=(v[i]*wx+v[i+1]*wy+v[i+2]*wz)/(wx*wx+wy*wy+wz*wz)
   const cx=v[i]-along*wx,cy=v[i+1]-along*wy,cz=v[i+2]-along*wz,left=exp(-dt*drag(sqrt(cx*cx+cy*cy+cz*cz),this.r[j],this.drag?.[j]))
   const p=calm*(along*wx+left*cx),q=calm*(along*wy+left*cy),s=calm*(along*wz+left*cz)
   if(same)for(let c=0;c<3;c++)goal[i+c]=x[i+c]+N[c]*p+N[3+c]*q+N[6+c]*s+weight[c]*dt*dt
   else{
    const dx=x[i]-middle[0],dy=x[i+1]-middle[1],dz=x[i+2]-middle[2]
    const X=a[0]+M[0]*dx+M[1]*dy+M[2]*dz+p-b[0],Y=a[1]+M[3]*dx+M[4]*dy+M[5]*dz+q-b[1],Z=a[2]+M[6]*dx+M[7]*dy+M[8]*dz+s-b[2]
    for(let c=0;c<3;c++)goal[i+c]=middle[c]+N[c]*X+N[3+c]*Y+N[6+c]*Z+weight[c]*dt*dt
   }
  }
  if(stem)for(let i=0;i<3*(this.stem+1);i++)x[i]=stem[i]
  if(edge)for(let c=0;c<3;c++)across[3*this.stem+c]=edge[c]
  if(this.loose&&this.neck)this.fly(weight,dt)
  let most=0
  for(let j=lead,i=3*lead;j<=n;j++,i+=3)for(let c=0;c<3;c++)x[i+c]=goal[i+c]-weight[c]*dt*dt
  if(swings)this.align()
  for(let j=0;j<=n;j++){
   const i=3*j
   most=max(most,(x[i]-o[i])**2+(x[i+1]-o[i+1])**2+(x[i+2]-o[i+2])**2)
   if(j>=lead){wayFrom(o,i,before);wayFrom(x,i,after);carryAcross(across,i,before,after,0)}
  }
  if(swings)this.align()
  this.path+=sqrt(most);this.worked=false
  this.went.fill(0);this.took=1
 }
 /** Moves the first piece of a part without a root to where its speed would take it. A part that falls is some millimetres further after every piece of time, too far for a search that starts where it was.
  * @param {number[]} weight - pull of the earth in head axes [mm/s2]
  * @param {number} dt - length of the piece of time [s]
  * @returns {undefined} changes shift and turn, moves the first piece
  * @equation first joint = goal - g dt^2; the piece swings from its old direction to the one between the places where its two joints would go
  * @source the same start as for all other joints, see `begin`
  * @limits none
  */
 fly(weight,dt){
  const {goal,x,shift,turn,neck:{origin}}=this,more=weight.map(w=>w*dt*dt)
  for(let c=0;c<3;c++)shift[c]=goal[c]-more[c]-origin[c]
  wayFrom(x,3,before);wayFrom(goal,3,after)
  const [p,q,r]=before,[u,v,w]=after,half=sqrt(max(0,2+2*(p*u+q*v+r*w))) // not a limit: rounding can make the sum smaller than 0
  // not a limit: a piece that would turn right round in 1/180 s starts from its old direction
  if(half>1e-3)turn.set(afterTurn([half/2,(q*w-r*v)/half,(r*u-p*w)/half,(p*v-q*u)/half],turn))
  this.stand()
 }
 /** Writes the equations of the rod in the pose x: inertia, bending, twisting, tension and fixed lengths.
  * @param {number} dt - length of the piece of time [s]
  * @param {number} fade - how long a bend goes on giving way [s]
  * @param {boolean} alone - true leaves out what holds a free neck, so that only the loc itself is in the equations [none]
  * @returns {undefined} fills band and side
  * @equation m (x - goal) / dt^2 = - slope of energy - fade x speed of bending - tension; |piece| = its length; the matrix leaves out how the slopes of the bends change. A free neck adds six equations: push of its hairs + everything that the stem gets = 0
  * @source Bergou et al. 2008, equation 3; implicit Euler with one linear solve per round (Baraff and Witkin 1998)
  * @limits rod-time, rod-fade, rod-length
  */
 gather(dt,fade,alone=false){
  const {x,across,n,stem,lead,swings,arm,along,long,mass,stiff,own,was,goal,pull,band:A,side:b,neck,middle:mid,edge:E,core:C,load:L}=this,rate=1/(dt*dt),late=fade/dt
  A.fill(0);b.fill(0);this.worked=this.bound=false
  if(neck){
   E.fill(0);C.fill(0);L.fill(0)
   if(!alone){neck.push(this.shift,this.turn,this.push,this.hold,false);L.set(this.push)}
  }
  if(swings){
   // The root: only the last joint of the stem and the twist of the stem can move.
   this.rooted(x,across,this.foot)
   const {tip,spin}=this.roots,slow=late*choices.root.fade,bend=stiff[0],turn=bend*spin/tip,B=bend*(1+slow),T=turn*(1+slow)
   const one=bend*(S[0]-own[0]+slow*(S[0]-was[0])),two=bend*(S[1]-own[1]+slow*(S[1]-was[1])),three=turn*(S[2]-own[2]+slow*(S[2]-was[2]))
   for(let i=0;i<3;i++){for(let c=0;c<3;c++)J[3*c+i]=S[12+3*i+c];J[9+i]=S[24+i]}
   for(let g=0;g<4;g++){
    const u=J[3*g],v=J[3*g+1],w=J[3*g+2]
    b[g]-=u*one+v*two+w*three
    for(let h=0;h<=g;h++)A[g*row+g-h]+=B*(u*J[3*h]+v*J[3*h+1])+T*w*J[3*h+2]
   }
  }
  for(let k=stem;k<n;k++){
   strain(x,across,k)
   // Of a stem that turns as a whole the last joint moves, and the pin stands: its last piece turns as much as all of it.
   if(swings&&k===stem)for(let i=3;i<12;i++)S[i]*=long[stem]/arm
   const at=wide*(k-lead),q=3*k,bend=stiff[k],turn=bend*choices.twist,B=bend*(1+late),T=turn*(1+late)
   const one=bend*(S[0]-own[q]+late*(S[0]-was[q])),two=bend*(S[1]-own[q+1]+late*(S[1]-was[q+1])),three=turn*(S[2]-own[q+2]+late*(S[2]-was[q+2]))
   for(let i=0;i<3;i++){
    for(let c=0;c<3;c++){const E=S[3+3*i+c],H=S[12+3*i+c];J[3*c+i]=-E;J[9+3*c+i]=E-H;J[21+3*c+i]=H}
    J[18+i]=S[21+i];J[30+i]=S[24+i]
   }
   if(neck&&k<stem+2){
    N.fill(0)
    for(let p=0,j=k-1;p<(k===stem?6:3);p+=3,j++){
     const a=3*j,rx=x[a]-mid[0],ry=x[a+1]-mid[1],rz=x[a+2]-mid[2]
     for(let i=0;i<3;i++){
      const u=J[3*p+i],v=J[3*p+3+i],w=J[3*p+6+i],s=6*i
      N[s]+=u;N[s+1]+=v;N[s+2]+=w;N[s+3]+=ry*w-rz*v;N[s+4]+=rz*u-rx*w;N[s+5]+=rx*v-ry*u
     }
    }
    // The last piece of the stem also turns about itself.
    if(k===stem){const d=long[k];for(let i=0;i<3;i++)for(let c=0;c<3;c++)N[6*i+3+c]+=J[18+i]*(x[q+c]-x[q-3+c])/d}
    for(let a=0;a<6;a++){
     L[a]-=N[a]*one+N[6+a]*two+N[12+a]*three
     for(let c=0;c<=a;c++)C[6*a+c]+=B*(N[a]*N[c]+N[6+a]*N[6+c])+T*N[12+a]*N[12+c]
    }
    for(let p=k===stem?7:3;p<11;p++){const g=6*(at+place[p]);for(let a=0;a<6;a++)E[g+a]+=B*(J[3*p]*N[a]+J[3*p+1]*N[6+a])+T*J[3*p+2]*N[12+a]}
   }
   const first=k<lead?7:k===lead?3:0
   for(let p=first;p<11;p++){
    const g=at+place[p],u=J[3*p],v=J[3*p+1],w=J[3*p+2],bu=B*u,bv=B*v,tw=T*w,line=g*row+g
    b[g]-=u*one+v*two+w*three
    for(let r=first;r<=p;r++)A[line-at-place[r]]+=bu*J[3*r]+bv*J[3*r+1]+tw*J[3*r+2]
   }
  }
  // The inner joints of a stem that turns are carried by its last one.
  if(swings)for(let j=1,i=3;j<stem;j++,i+=3){const g=along[j],m=g*mass[j]*rate;for(let c=0;c<3;c++){A[c*row]+=g*m;b[c]+=m*(goal[i+c]-x[i+c])}}
  for(let j=lead;j<=n;j++){
   const at=wide*(j-lead),i=3*j,m=mass[j]*rate,q=j===stem?3*this.pin:i-3
   for(let c=0;c<3;c++){A[(at+c)*row]+=m;b[at+c]+=m*(goal[i+c]-x[i+c])}
   const dx=x[i]-x[q],dy=x[i+1]-x[q+1],dz=x[i+2]-x[q+2],d=sqrt(dx*dx+dy*dy+dz*dz),t=[dx/d,dy/d,dz/d],inner=j>lead
   // A tight rod resists being moved sideways. A rod under pressure would give way instead: that part is left to the next round.
   const tight=max(0,pull[j])/d
   for(let c=0;c<3;c++){
    for(let e=0;e<3;e++){
     const g=tight*((c===e?1:0)-t[c]*t[e])
     if(e<=c){A[(at+c)*row+c-e]+=g;if(inner)A[(at-wide+c)*row+c-e]+=g}
     if(inner)A[(at+c)*row+wide+c-e]-=g
    }
    A[(at+4)*row+4-c]=t[c]
    if(inner)A[(at+4)*row+9-c]=-t[c]
   }
   A[(at+4)*row]=-1e-9
   b[at+4]=(j===stem?arm:long[j])-d
   if(neck&&!inner){
    const rx=x[i-3]-mid[0],ry=x[i-2]-mid[1],rz=x[i-1]-mid[2],[p,q,r]=t
    K[0]=tight*(1-p*p);K[1]=-tight*p*q;K[2]=tight*(1-q*q);K[3]=-tight*p*r;K[4]=-tight*q*r;K[5]=tight*(1-r*r)
    this.bear(rx,ry,rz,none,K,1,-1)
    E[24]-=p;E[25]-=q;E[26]-=r;E[27]-=ry*r-rz*q;E[28]-=rz*p-rx*r;E[29]-=rx*q-ry*p
   }
  }
  if(neck)for(let j=0;j<=stem;j++){
   const i=3*j,m=mass[j]*rate
   K[0]=K[2]=K[5]=m;K[1]=K[3]=K[4]=0
   for(let c=0;c<3;c++)load[c]=m*(goal[i+c]-x[i+c])
   this.bear(x[i]-mid[0],x[i+1]-mid[1],x[i+2]-mid[2],load,K)
  }
 }
 /** Adds a spring that holds a place on the rod.
  * @param {number} j - piece on which the place lies, named after its outer joint; a piece of the stem only when the neck is free or the stem turns on its root hairs [none]
  * @param {number} s - where on the piece, 0 at the inner and 1 at the outer joint [share]
  * @param {number[]} K - stiffness: xx, xy, yy, xz, yz, zz [N/mm]
  * @param {number[]} f - force on the place in the pose x [N]
  * @returns {undefined} changes band and side
  * @equation the force f - K move is shared between both joints by 1 - s and s
  * @source statics
  * @limits none
  */
 spring(j,s,K,f){
  const {band:A,side:b,stem,lead,x,middle:m,neck}=this,at=wide*(j-lead),low=j>lead?1-s:0 // not a limit: the inner joint of the first free piece belongs to the stem and has no unknowns
  if(j<=stem&&this.swings){
   const g=this.partAt(j,s)
   for(let c=0;c<3;c++){b[c]+=g*f[c];for(let e=0;e<=c;e++)A[c*row+c-e]+=g*g*K[c*(c+1)/2+e]}
   return
  }
  if(j<=stem){
   const a=3*j,way=[0,1,2].map(c=>x[a-3+c]+s*(x[a+c]-x[a-3+c])-m[c])
   this.bear(...way,f,K);return
  }
  if(neck&&j===stem+1&&s<1){const a=3*stem;this.bear(x[a]-m[0],x[a+1]-m[1],x[a+2]-m[2],f,K,1-s,s)}
  for(let c=0;c<3;c++){
   b[at+c]+=s*f[c]
   if(low)b[at-wide+c]+=low*f[c]
   for(let e=0;e<3;e++){
    const k=K[c>e?c*(c+1)/2+e:e*(e+1)/2+c]
    if(e<=c){A[(at+c)*row+c-e]+=s*s*k;if(low)A[(at-wide+c)*row+c-e]+=low*low*k}
    if(low)A[(at+c)*row+wide+c-e]+=s*low*k
   }
  }
 }
 /** Solves the equations as they are, without the forces of the locs that it is solved together with.
  * @returns {undefined} side becomes the move of the joints, load that of a free neck [mm, rad]; nothing happens yet for a loc that is solved together with those that it has grown into, see `Rods.wed`
  * @equation see `gather`
  * @source linear algebra
  * @limits none
  */
 work(){
  if(this.bound)return
  const {band,side,free}=this,count=wide*free
  factor(band,count);solve(band,side,count)
  if(this.neck)this.workNeck()
  this.worked=true
 }
 /** Solves the six equations of a free neck together with those of the loc.
  * @returns {undefined} load becomes shift and turn of the neck in this round; side becomes the solution of the loc with it; six and root stay for `give` and `lean` [mm, rad]
  * @equation (C + hold - E^T A^-1 E) d = L - E^T A^-1 b, then A^-1 b - A^-1 E d; A = band of the loc, already factored, C = core, L = load; see `reduce`
  * @source elimination of one block (Schur complement)
  * @limits rod-neck
  */
 workNeck(){
  const {side:b,free,core:C,hold,load:L,six:W,root:S,neck}=this,count=wide*free
  this.reduce()
  for(let k=0;k<36;k++)S[k]=C[k]+hold[k]
  if(!factorSix(S)){
   // The hairs would tip over in this pose: leave out what can be negative.
   this.tipped=(this.tipped??0)+1 // not a limit: counts from 0
   neck.push(this.shift,this.turn,this.push,hold,true)
   for(let k=0;k<36;k++)S[k]=C[k]+hold[k]
   // Still not? Then the neck stays where it is in this round.
   if(!factorSix(S)){S.fill(0);for(let k=0;k<36;k+=7)S[k]=1e30}
  }
  solveSix(S,L)
  for(let a=0;a<6;a++)for(let g=0,s=a*count;g<count;g++)b[g]-=W[s+g]*L[a]
 }
 /** Takes the joints of the loc out of the equations of its free neck. What is left says how the loc answers when the neck moves.
  * @returns {undefined} core becomes the stiffness of the loc as its neck feels it, load what it puts on the neck in this pose; six holds A^-1 E for `workNeck`, `give` and `lean` [N/mm, N, N mm]
  * @equation C - E^T A^-1 E and L - E^T A^-1 b, as in `workNeck`; side holds A^-1 b already, or nothing when only the stiffness is asked for
  * @source elimination of one block (Schur complement)
  * @limits none
  */
 reduce(){
  const {band,side:b,free,edge:E,core:C,load:L,six:W}=this,count=wide*free,rows=min(10,count) // not a limit: a loc with one free piece has five rows
  for(let a=0;a<6;a++){
   const w=W.subarray(a*count,(a+1)*count)
   w.fill(0)
   for(let g=0;g<rows;g++)w[g]=E[6*g+a]
   solve(band,w,count)
   for(let g=0;g<rows;g++)L[a]-=E[6*g+a]*b[g]
  }
  for(let a=0;a<6;a++)for(let c=0;c<=a;c++){
   let sum=C[6*a+c]
   for(let g=0;g<rows;g++)sum-=(E[6*g+a]*W[c*count+g]+E[6*g+c]*W[a*count+g])/2
   C[6*a+c]=C[6*c+a]=sum
  }
 }
 /** How a place of the loc hangs on its unknowns.
  * @param {object} one - a touching place, as `Rods.meet` writes it: {A, i, s, B, j, u} = both locs, their pieces and the shares along them [none]
  * @param {object} hook - receives at: row of the outer joint of the piece [none]; high and low: shares of the outer and of the inner joint [share]; neck: share of the free neck [share]; r: from the middle of the neck to where the force on it acts [mm]; sign: 1 for the first loc of the pair, -1 for the second [none]
  * @returns {object} hook
  * @equation place = (1 - s) x(i-1) + s x(i); joints of the stem move with the neck, or with the last one of them when the stem turns on its root hairs, or not at all
  * @source geometry
  * @limits none
  */
 hang(one,hook){
  const first=one.A===this,piece=first?one.i:one.j,share=first?one.s:one.u,{x,stem,lead,middle:m,neck}=this,own=piece<=stem,a=3*(own?piece:stem),{r}=hook
  if(this.swings){
   hook.sign=first?1:-1;hook.at=own?0:wide*(piece-lead);hook.high=own?this.partAt(piece,share):share;hook.low=own?0:1-share;hook.neck=0 // not a limit: nothing else carries this place
   return hook
  }
  hook.sign=first?1:-1;hook.at=wide*(piece-stem-1);hook.high=own?0:share;hook.low=piece>stem+1?1-share:0;hook.neck=!neck?0:own?1:piece===stem+1?1-share:0 // not a limit: shares of the joints that carry this place
  for(let c=0;c<3;c++)r[c]=(own?x[a-3+c]+share*(x[a+c]-x[a-3+c]):x[a+c])-m[c]
  return hook
 }
 /** How far a place of the loc moves with the solution that `work` has found.
  * @param {object} one - a touching place [as in `hang`]
  * @param {number[]} out - the way is added to it, with the sign of the loc in the pair [mm]
  * @returns {undefined} changes out
  * @equation low m(i-1) + high m(i) + neck (shift + turn x r)
  * @source `hang`
  * @limits none
  */
 wayOf(one,out){
  const {at,high,low,neck,r:[x,y,z],sign}=this.hang(one,hook),{side:b,load:d}=this
  if(at>=0)for(let c=0;c<3;c++)out[c]+=sign*(high*b[at+c]+(low?low*b[at-wide+c]:0)) // not a limit: the joint before is part of the stem
  if(neck){const n=sign*neck;out[0]+=n*(d[0]+d[4]*z-d[5]*y);out[1]+=n*(d[1]+d[5]*x-d[3]*z);out[2]+=n*(d[2]+d[3]*y-d[4]*x)}
 }
 /** Says how far the touching places of the loc give way when one of them is pushed.
  * @param {object[]} list - the touching places of this loc in its group, see `hang`; one.c = number of the place in the group. They get sorted from the root to the tip [none]
  * @returns {object} {own: numbers of these places in the group; block: the part of this loc in the give of the group, 3 x places squared numbers by rows, see `balance` in coupling.js} [none, mm/N]
  * @equation J^T A^-1 J, J = shares of the unknowns in every place; a free neck adds (J_L - E^T A^-1 J)^T S^-1 (J_L - E^T A^-1 J)
  * @source linear algebra; A and S are factored by `work`
  * @limits couple-straight
  */
 give(list){
  const {band,free,edge:E,six:W,root:S,neck}=this,count=wide*free,rows=min(10,count),long=3*count,size=3*list.length,M=new Float64Array(size*size) // not a limit: as in `workNeck`
  if(columns.length<long*list.length)columns=new Float64Array(2*long*list.length)
  // From the root to the tip: then every place needs only the answers of the places behind it.
  list.sort((p,q)=>(p.A===this?p.i+p.s:p.j+p.u)-(q.A===this?q.i+q.s:q.j+q.u))
  for(let p=0;p<list.length;p++){
   const h=this.hang(list[p],hooks[p]??={r:[0,0,0],D:new Float64Array(18)}),X=columns.subarray(p*long,(p+1)*long),{at,D}=h // not a limit: a new work space
   X.fill(0)
   if(at>=0){
    for(let c=0;c<3;c++){X[3*(at+c)+c]=h.high;if(h.low)X[3*(at-wide+c)+c]=h.low}
    const first=h.low?at-wide:at
    solveThree(band,X,count,first,neck?0:first)
   }
   if(!neck)continue
   const n=h.neck,[x,y,z]=h.r
   D.fill(0);D[0]=D[4]=D[8]=n;D[10]=-n*z;D[11]=n*y;D[12]=n*z;D[14]=-n*x;D[15]=-n*y;D[16]=n*x
   for(let c=0;c<3;c++){
    for(let a=0;a<6;a++){let sum=D[3*a+c];for(let g=0;g<rows;g++)sum-=E[6*g+a]*X[3*g+c];turns[a]=sum}
    solveSix(S,turns)
    for(let a=0;a<6;a++){const d=D[3*a+c]=turns[a],s=a*count;for(let g=0;g<count;g++)X[3*g+c]-=W[s+g]*d}
   }
  }
  for(let p=0;p<list.length;p++)for(let q=p;q<list.length;q++){
   const {at,high,low,neck:n,r:[x,y,z],sign}=hooks[q],{D,sign:own}=hooks[p],X=p*long,sum=sign*own,P=3*p,Q=3*q
   for(let c=0;c<3;c++)for(let e=0;e<3;e++){
    let way=0
    if(at>=0){way=high*columns[X+3*(at+e)+c];if(low)way+=low*columns[X+3*(at-wide+e)+c]}
    if(n)way+=n*(D[3*e+c]+(e===0?D[12+c]*z-D[15+c]*y:e===1?D[15+c]*x-D[9+c]*z:D[9+c]*y-D[12+c]*x))
    M[(Q+e)*size+P+c]+=sum*way
    if(q>p)M[(P+c)*size+Q+e]+=sum*way
   }
  }
  return {own:list.map(one=>one.c),block:M}
 }
 /** As `give`, only along the directions in which the places are pushed. Enough for locs that do not rub on each other, whose stem stays where it is.
  * @param {object[]} list - the touching places of this loc [as in `give`]
  * @returns {object} {own: as in `give`; block: places squared numbers by rows, see `press` in coupling.js} [none, mm/N]
  * @equation n^T J^T A^-1 J n, n = direction of a place
  * @source linear algebra; A is factored by `work`
  * @limits couple-straight
  */
 giveAlong(list){
  const {band,free}=this,count=wide*free,size=list.length,M=new Float64Array(size*size)
  if(columns.length<count*size)columns=new Float64Array(2*count*size)
  list.sort((p,q)=>(p.A===this?p.i+p.s:p.j+p.u)-(q.A===this?q.i+q.s:q.j+q.u))
  for(let p=0;p<size;p++){
   const h=this.hang(list[p],hooks[p]??={r:[0,0,0],D:new Float64Array(18)}),X=columns.subarray(p*count,(p+1)*count),{at,high,low,sign}=h,n=h.way??=[0,0,0] // not a limit: a new work space
   n[0]=sign*list[p].x;n[1]=sign*list[p].y;n[2]=sign*list[p].z
   X.fill(0)
   if(at<0)continue
   for(let c=0;c<3;c++){X[at+c]=high*n[c];if(low)X[at-wide+c]=low*n[c]}
   const first=low?at-wide:at
   solve(band,X,count,first,first)
  }
  for(let p=0;p<size;p++)for(let q=p;q<size;q++){
   const {at,high,low,way:n}=hooks[q],X=p*count
   if(at<0)continue
   let way=0
   for(let c=0;c<3;c++)way+=n[c]*(high*columns[X+at+c]+(low?low*columns[X+at-wide+c]:0)) // not a limit: the joint before is part of the stem
   M[q*size+p]=M[p*size+q]=way
  }
  return {own:list.map(one=>one.c),block:M}
 }
 /** Adds the forces of the locs that it touches to the solution.
  * @param {object[]} list - its touching places, see `hang`, with the force on the first loc of each pair [N]
  * @returns {undefined} changes side and load
  * @equation A^-1 J f, with a free neck as in `workNeck`
  * @source linear algebra
  * @limits none
  */
 lean(list){
  const {band,side,free,edge:E,six:W,root:S,load:L,neck}=this,count=wide*free,rows=min(10,count) // not a limit: as in `workNeck`
  if(answer.length<count)answer=new Float64Array(2*count)
  const b=answer.fill(0,0,count)
  turns.fill(0)
  for(const one of list){
   const {at,high,low,neck:n,r:[x,y,z],sign}=this.hang(one,hook),[p,q,r]=one.force
   if(at>=0)for(let c=0;c<3;c++){b[at+c]+=sign*high*one.force[c];if(low)b[at-wide+c]+=sign*low*one.force[c]}
   if(n){const m=sign*n;turns[0]+=m*p;turns[1]+=m*q;turns[2]+=m*r;turns[3]+=m*(y*r-z*q);turns[4]+=m*(z*p-x*r);turns[5]+=m*(x*q-y*p)}
  }
  solve(band,b,count)
  if(neck){
   for(let a=0;a<6;a++)for(let g=0;g<rows;g++)turns[a]-=E[6*g+a]*b[g]
   solveSix(S,turns)
   for(let a=0;a<6;a++){L[a]+=turns[a];for(let g=0,s=a*count;g<count;g++)b[g]-=W[s+g]*turns[a]}
  }
  for(let g=0;g<count;g++)side[g]+=b[g]
 }
 /** How much of its next move a loc takes when that move turns back on the last one.
  * @param {number} share - part of the move that it may take [share]
  * @returns {number} part of the move that it takes [share]
  * @equation w = w0 r0·(r0 - r) / |r - r0|^2 with the last move r0, of which w0 was taken, and the next one r, when r·r0 < 0 and |r| > |r0| / 2. A loc that would run to and fro between two poses goes to the middle: w = 1/2. Otherwise w = 2 w0, at most 1
  * @source Aitken's rule for vectors: Kuettler and Wall 2008, https://doi.org/10.1007/s00466-008-0255-5; formula (18) of https://arxiv.org/pdf/1407.0893. Only for a move that turns back, because without one the full step ends sooner (own choice)
  * @limits rod-calm
  */
 calmer(share){
  const {side:b,went,free}=this
  let both=0,now=0,last=0
  for(let k=0;k<free;k++)for(let c=0;c<3;c++){const r=b[wide*k+c],s=went[3*k+c];both+=r*s;now+=r*r;last+=s*s;went[3*k+c]=r}
  share=min(share,both<0&&4*now>last?this.took*(last-both)/(now-2*both+last):2*this.took)
  this.took=share
  return share
 }
 /** Moves the rod to the solution of its equations.
  * @param {number} cap - longest way of a joint; a longer move is shortened as a whole [mm]
  * @param {boolean} calm - true takes less of a move that turns back on the last one, see `calmer` [none]
  * @returns {number} largest move of a joint [mm]; a free neck leaves in `gives` what the loc puts on it, counted like the loads of the scalp: in the resting pose it is the resting load [N, N mm]
  * @equation see `gather`; no piece turns by more than `choices.turn` in one round; gives = extra of `take` - push of everything that holds the neck, after the move
  * @source linear algebra; balance of a neck without mass
  * @limits rod-turn
  */
 move(cap=Infinity,calm=false){
  const {x,across,n,stem,lead,swings,arm,pull,side:b,free,long,neck,load:d,middle:mid,gives,extra,push,hold}=this
  if(!free&&!neck)return 0
  if(!this.worked)this.work()
  this.worked=false
  let most=0,bend=0,way=0,longest=0
  if(neck){
   bend=sqrt(d[3]*d[3]+d[4]*d[4]+d[5]*d[5])
   for(const i of [0,3*stem])way=max(way,sqrt((x[i]-mid[0])**2+(x[i+1]-mid[1])**2+(x[i+2]-mid[2])**2))
   way=sqrt(d[0]*d[0]+d[1]*d[1]+d[2]*d[2])+bend*way
  }
  for(let j=lead;j<=n;j++){
   const at=wide*(j-lead),in_=j>lead
   const u=b[at]-(in_?b[at-wide]:0),v=b[at+1]-(in_?b[at-wide+1]:0),w=b[at+2]-(in_?b[at-wide+2]:0)
   bend=max(bend,sqrt(u*u+v*v+w*w)/(j===stem?arm:long[j]));longest=max(longest,b[at]*b[at]+b[at+1]*b[at+1]+b[at+2]*b[at+2])
   pull[j]=b[at+4]
  }
  const whole=min(bend>choices.turn?choices.turn/bend:1,longest>cap*cap?cap/sqrt(longest):1),share=calm?this.calmer(whole):whole,old=[x[3*stem],x[3*stem+1],x[3*stem+2]]
  if(neck){
   for(let r=0;r<6;r++){let sum=extra[r]-push[r];for(let c=0;c<6;c++)sum+=hold[6*r+c]*share*d[c];gives[r]=sum}
   const {shift,turn:q}=this,a=share*d[3]/2,e=share*d[4]/2,f=share*d[5]/2,[w,u,v,z]=q,size=1/sqrt((1+a*a+e*e+f*f)*(w*w+u*u+v*v+z*z))
   for(let c=0;c<3;c++)shift[c]+=share*d[c]
   q[0]=size*(w-a*u-e*v-f*z);q[1]=size*(u+a*w+e*z-f*v);q[2]=size*(v+e*w+f*u-a*z);q[3]=size*(z+f*w+a*v-e*u)
   this.stand()
   for(let c=0;c<3;c++)most=max(most,abs(d[c]),abs(x[3*stem+c]-old[c])/share)
  }
  if(swings){
   const a=3*stem
   wayFrom(x,a,before)
   for(let c=0;c<3;c++){x[a+c]+=share*b[c];most=max(most,abs(b[c]))}
   this.align()
   wayFrom(x,a,after);carryAcross(across,a,before,after,share*b[3]);this.align()
  }
  for(let j=stem+1,[ox,oy,oz]=old;j<=n;j++){
   const at=wide*(j-lead),i=3*j
   let dx=x[i]-ox,dy=x[i+1]-oy,dz=x[i+2]-oz,d=sqrt(dx*dx+dy*dy+dz*dz)
   before[0]=dx/d;before[1]=dy/d;before[2]=dz/d
   ox=x[i];oy=x[i+1];oz=x[i+2]
   for(let c=0;c<3;c++)x[i+c]+=share*b[at+c]
   most=max(most,abs(b[at]),abs(b[at+1]),abs(b[at+2]))
   dx=x[i]-x[i-3];dy=x[i+1]-x[i-2];dz=x[i+2]-x[i-1];d=sqrt(dx*dx+dy*dy+dz*dz)
   after[0]=dx/d;after[1]=dy/d;after[2]=dz/d
   carryAcross(across,i,before,after,share*b[at+3])
  }
  this.path+=share*max(way,1.7321*most)
  return share*most
 }
 /** Ends a piece of time: gives every piece exactly its length and works out the speed.
  * @param {number} dt - length of the piece of time [s]
  * @param {object} head - as in `begin` [none, mm]
  * @returns {number} fastest movement of a joint, as seen from the head [mm/s]; a free neck hears where it has gone
  * @equation from the root outwards x(j) = x(j-1) + length x direction; v = (place now - place before) / dt in the room
  * @source geometry
  * @limits rod-length
  */
 end(dt,head){
  const {x,o,v,n,stem,long,arm}=this,{from,to}=head,M=from.matrix,N=to.matrix,a=from.origin,b=to.origin,same=from===to
  let most=0,way=0
  if(this.swings){
   const i=3*stem,q=3*this.pin,dx=x[i]-x[q],dy=x[i+1]-x[q+1],dz=x[i+2]-x[q+2],d=sqrt(dx*dx+dy*dy+dz*dz),f=arm/d
   x[i]=x[q]+f*dx;x[i+1]=x[q+1]+f*dy;x[i+2]=x[q+2]+f*dz
   way=abs(arm-d);this.align()
  }
  for(let j=stem+1;j<=n;j++){
   const i=3*j,dx=x[i]-x[i-3],dy=x[i+1]-x[i-2],dz=x[i+2]-x[i-1],d=sqrt(dx*dx+dy*dy+dz*dz),f=long[j]/d
   x[i]=x[i-3]+f*dx;x[i+1]=x[i-2]+f*dy;x[i+2]=x[i-1]+f*dz
   way=max(way,abs(long[j]-d))
  }
  this.path+=way
  for(let i=0;i<3*(n+1);i+=3){
   const p=x[i]-o[i],q=x[i+1]-o[i+1],s=x[i+2]-o[i+2]
   most=max(most,p*p+q*q+s*s)
   if(same)for(let c=0;c<3;c++)v[i+c]=(N[3*c]*p+N[3*c+1]*q+N[3*c+2]*s)/dt
   else{
    const X=x[i]-middle[0],Y=x[i+1]-middle[1],Z=x[i+2]-middle[2],P=o[i]-middle[0],Q=o[i+1]-middle[1],R=o[i+2]-middle[2]
    for(let c=0;c<3;c++)v[i+c]=(b[c]+N[3*c]*X+N[3*c+1]*Y+N[3*c+2]*Z-a[c]-M[3*c]*P-M[3*c+1]*Q-M[3*c+2]*R)/dt
   }
  }
  if(this.neck)this.neck.end(this.shift,this.turn)
  return sqrt(most)/dt
 }
}

// ---------------------------------------------------------------- what touches what

/** How stiff a loc is against bending, as the slider sets it.
 * @param {number} stiffness - setting of the case, 0 to 1 [none]
 * @returns {number} factor on `locStiffness` in carry.js, 1 at the starting value 0.52 [ratio]
 * @equation (0.32 + 2.25 s^2) / (0.32 + 2.25 x 0.52^2)
 * @source the slider of older versions, so that its two ends keep their meaning: 0.34 and 2.8 times the starting value
 * @limits rod-stiffness
 */
export const firmness=stiffness=>(.32+2.25*stiffness*stiffness)/(.32+2.25*.52*.52)

/** Place of a piece of a rod where its surface comes nearest to a ball. A piece gets thinner or thicker along its way, so this is not where its middle line is nearest.
 * @param {Float64Array} x - joints of the rod, 3 per joint [mm]
 * @param {Float64Array} r - its radii at the joints [mm]
 * @param {number} j - number of the piece, named after its outer joint [none]
 * @param {number} px - middle of the ball [mm]
 * @param {number} py - same, second number [mm]
 * @param {number} pz - same, third number [mm]
 * @returns {number} share along the piece, 0 at its inner joint [share]
 * @equation least |a + s u - p| - r(s): s = s0 + h r' / (l sqrt(l^2 - r'^2)), s0 = place of the middle line nearest to p, h = distance there, l = |u|, r' = change of the radius over the piece; the thicker end when |r'| >= l
 * @source geometry; the same rule as `edge` in lab/clearance.js
 * @limits none
 */
function widest(x,r,j,px,py,pz){
 const a=3*j,ux=x[a]-x[a-3],uy=x[a+1]-x[a-2],uz=x[a+2]-x[a-1],wx=x[a-3]-px,wy=x[a-2]-py,wz=x[a-1]-pz,more=r[j]-r[j-1],square=ux*ux+uy*uy+uz*uz,left=square-more*more
 if(!(left>0))return more>0?1:0 // not a limit: the thicker end, see above
 const at=-(wx*ux+wy*uy+wz*uz)/square,h=sqrt((wx+at*ux)**2+(wy+at*uy)**2+(wz+at*uz)**2),s=at+h*more/sqrt(square*left)
 return s<0?0:s>1?1:s // not a limit: the ends of a piece
}

/** The parts that are there of two pieces that touch, when a loc was cut in them, see `filled`.
 * @type {object} x: both ends [mm], r: radii there [mm], from: where the part begins on the whole piece [share], share: how much of the whole piece it is [share]
 * @equation none, work space
 * @source this file
 * @limits none
 */
const cutA={x:new Float64Array(6),r:[0,0],from:0,share:1}
/** The same for the second loc.
 * @type {object} x [mm], r [mm], from [share], share [share], as in `cutA`
 * @equation none, work space
 * @source this file
 * @limits none
 */
const cutB={x:new Float64Array(6),r:[0,0],from:0,share:1}
/** The part of a piece that is there, as a piece of its own.
 * @param {Rod} rod - the loc [none]
 * @param {Float64Array} rod.x - its joints, 3 per joint [mm]
 * @param {Float64Array} rod.r - its radii at the joints [mm]
 * @param {number} rod.n - number of its last joint [none]
 * @param {number} rod.first - where the loc begins on its first piece [share]
 * @param {number} rod.last - where it ends on its last piece [share]
 * @param {number} i - number of the piece, named after its outer joint [none]
 * @param {object} out - receives x: both ends [mm], r: radii there [mm], from: where it begins on the whole piece [share], share: how much of the whole piece it is [share]
 * @returns {object} out
 * @equation ends = inner joint + share x way to the outer joint; the radius in the same way
 * @source geometry
 * @limits rod-end
 */
function filled({x,r,n,first,last},i,out){
 const from=i===1?first:0,to=i===n?last:1,a=3*i
 for(let c=0;c<3;c++){const p=x[a-3+c],way=x[a+c]-p;out.x[c]=p+from*way;out.x[3+c]=p+to*way}
 out.r[0]=r[i-1]+from*(r[i]-r[i-1]);out.r[1]=r[i-1]+to*(r[i]-r[i-1]);out.from=from;out.share=to-from
 return out
}

/** Places of two pieces where their surfaces come nearest to each other or lie deepest in each other.
 * @param {Rod} A - first loc [none]
 * @param {number} i - number of its piece, named after its outer joint [none]
 * @param {Rod} B - second loc [none]
 * @param {number} j - number of its piece [none]
 * @param {number[]} out - receives the shares s and t along both pieces (0 = inner joint), the way from the middle line of the second to that of the first, and the radii of both there [share, share, mm, mm, mm, mm, mm]
 * @returns {number} distance of the two places on the middle lines [mm]
 * @equation least D - rA(s) - rB(t) for 0 <= s, t <= 1, D = |w + s u - t v|. Inside both pieces both slopes are 0: (s, t) = (s0, t0) + D (s1, t1), (s0, t0) = nearest places of the two middle lines, h = their distance, (s1, t1) = M^-1 (rA', rB'), M = ((u.u, -u.v), (-u.v, v.v)), and D = h / sqrt(1 - rA' s1 - rB' t1). Otherwise one of the places is an end of its piece, and `widest` finds the other
 * @source derived here; without rA' and rB' it is the formula for two straight pieces (Ericson, Real-Time Collision Detection, 2005, section 5.1.9). The function has one lowest place, because a length grows at least in a straight line. So the push of a contact is the slope of one energy, and a loc that is pushed out does not lose the contact as long as both surfaces overlap
 * @limits rod-surface, rod-end
 */
export function surfaces(A,i,B,j,out){
 if(A.cut&&(i===1||i===A.n)||B.cut&&(j===1||j===B.n)){
  const p=A.cut?filled(A,i,cutA):null,q=B.cut?filled(B,j,cutB):null,far=surfaces(p??A,p?1:i,q??B,q?1:j,out)
  if(p)out[0]=p.from+p.share*out[0]
  if(q)out[1]=q.from+q.share*out[1]
  return far
 }
 const x=A.x,y=B.x,a=3*i,b=3*j,ra=A.r[i-1],rb=B.r[j-1],p=A.r[i]-ra,q=B.r[j]-rb
 const ux=x[a]-x[a-3],uy=x[a+1]-x[a-2],uz=x[a+2]-x[a-1],vx=y[b]-y[b-3],vy=y[b+1]-y[b-2],vz=y[b+2]-y[b-1],wx=x[a-3]-y[b-3],wy=x[a-2]-y[b-2],wz=x[a-1]-y[b-1]
 const uu=ux*ux+uy*uy+uz*uz,vv=vx*vx+vy*vy+vz*vz,uv=ux*vx+uy*vy+uz*vz,uw=ux*wx+uy*wy+uz*wz,vw=vx*wx+vy*wy+vz*wz,area=uu*vv-uv*uv
 let s=-1,t=-1
 if(area>1e-9*uu*vv){
  const s1=(vv*p+uv*q)/area,t1=(uv*p+uu*q)/area,left=1-p*s1-q*t1
  if(left>0){
   s=(uv*vw-vv*uw)/area;t=(uu*vw-uv*uw)/area
   const far=sqrt(((wx+s*ux-t*vx)**2+(wy+s*uy-t*vy)**2+(wz+s*uz-t*vz)**2)/left)
   s+=far*s1;t+=far*t1
  }
 }
 if(!(s>=0&&s<=1&&t>=0&&t<=1)){
  // One place is an end: of the first piece, then of the second.
  let least=Infinity
  for(let end=0;end<4;end++){
   const first=end<2,at=end&1,e=first?at:widest(x,A.r,i,y[b-3]+at*vx,y[b-2]+at*vy,y[b-1]+at*vz),g=first?widest(y,B.r,j,x[a-3]+at*ux,x[a-2]+at*uy,x[a-1]+at*uz):at
   const gap=sqrt((wx+e*ux-g*vx)**2+(wy+e*uy-g*vy)**2+(wz+e*uz-g*vz)**2)-e*p-g*q
   if(gap<least){least=gap;s=e;t=g}
  }
 }
 const dx=wx+s*ux-t*vx,dy=wy+s*uy-t*vy,dz=wz+s*uz-t*vz
 out[0]=s;out[1]=t;out[2]=dx;out[3]=dy;out[4]=dz;out[5]=ra+s*p;out[6]=rb+t*q
 return sqrt(dx*dx+dy*dy+dz*dz)
}

/** Does the surface behind a joint come nearer to another loc or go away from it?
 * @param {Float64Array} x - joints of a rod, 3 per joint [mm]
 * @param {Float64Array} r - its radii [mm]
 * @param {number} j - number of the joint, with a piece behind it [none]
 * @param {number} dx - unit vector from the other loc to this one [none]
 * @param {number} dy - same, second number [none]
 * @param {number} dz - same, third number [none]
 * @returns {number} below 0 when it comes nearer, above 0 when it goes away [mm]
 * @equation (x(j+1) - x(j)) . way - (r(j+1) - r(j))
 * @source geometry; a joint is the nearest place of a bent line only when neither of its two pieces leads nearer (Ericson, Real-Time Collision Detection, 2005, section 5.1.2, regions of corners)
 * @limits none
 */
const ahead=(x,r,j,dx,dy,dz)=>{const a=3*j;return (x[a+3]-x[a])*dx+(x[a+4]-x[a+1])*dy+(x[a+5]-x[a+2])*dz-r[j+1]+r[j]}

/** Does a neighbouring piece speak for this contact? The end of one piece is the start of the next: it counts once, and only when the next piece has no nearer place.
 * @param {Rod} A - first loc [none]
 * @param {number} i - number of its piece [none]
 * @param {Rod} B - second loc [none]
 * @param {number} j - number of its piece [none]
 * @param {number} far - distance of the two places [mm]
 * @param {number[]} at - both places, as `surfaces` has found them [as there]
 * @returns {boolean} true when this pair has to be left out [none]
 * @equation at a start: the piece before it is in the list as well; at an end: `ahead` < 0
 * @source geometry
 * @limits none
 */
export function elsewhere(A,i,B,j,far,[s,u,dx,dy,dz]){
 return s===0&&i>1&&(i-1>A.solid||j>B.solid)||u===0&&j>1&&(j-1>B.solid||i>A.solid)
  ||s===1&&i<A.n&&ahead(A.x,A.r,i,dx/far,dy/far,dz/far)<0||u===1&&j<B.n&&ahead(B.x,B.r,j,-dx/far,-dy/far,-dz/far)<0
}
/** How far apart two places of two locs are in the resting pose.
 * @param {Rod} A - first loc [none]
 * @param {Float64Array} A.drawn - its joints there, 3 numbers each [mm]
 * @param {number} i - number of its piece [none]
 * @param {number} s - share along it [share]
 * @param {Rod} B - second loc [none]
 * @param {Float64Array} B.drawn - its joints there [mm]
 * @param {number} j - number of its piece [none]
 * @param {number} u - share along it [share]
 * @returns {number} distance [mm]
 * @equation |p(s) - q(u)|, both straight between two joints
 * @source geometry
 * @limits none
 */
export function apartDrawn({drawn:p},i,s,{drawn:q},j,u){
 const a=3*i,b=3*j
 let sum=0
 for(let c=0;c<3;c++)sum+=(p[a-3+c]+s*(p[a+c]-p[a-3+c])-q[b-3+c]-u*(q[b+c]-q[b-3+c]))**2
 return sqrt(sum)
}

/** Adds the pieces of two locs that lie near each other to the list of pairs.
 * @param {Rod} A - first loc [none]
 * @param {number} a - its number among the locs [none]
 * @param {number} from - its first piece that is looked at [none]
 * @param {number} to - its last one [none]
 * @param {Rod} B - second loc [none]
 * @param {number} b - its number [none]
 * @param {number} first - its first piece that is looked at [none]
 * @param {number} last - its last one [none]
 * @param {Int32Array} pairs - the list: number of the loc and of its piece, twice per pair [none]
 * @param {number} filled - how much of the list is in use [none]
 * @returns {number} how much of it is in use now [none]
 * @equation |middle - middle'| < half lengths + radii + rooms + `choices.near`, with the locs where they were listed
 * @source `Rods.pair`
 * @limits none
 */
function listNear(A,a,from,to,B,b,first,last,pairs,filled){
 const p=A.sizes,q=B.sizes,room=choices.near+A.room+B.room,own=A.solid,other=B.solid
 for(let i=from;i<=to;i++){
  const x=p[4*i],y=p[4*i+1],z=p[4*i+2],size=p[4*i+3]+room
  // Two stems stand in the skin and never come nearer to each other.
  for(let j=i<=own?max(first,other+1):first;j<=last;j++){ // not a limit: see above
   const dx=x-q[4*j],dy=y-q[4*j+1],dz=z-q[4*j+2],need=size+q[4*j+3]
   if(dx*dx+dy*dy+dz*dz<need*need){pairs[filled]=a;pairs[filled+1]=i;pairs[filled+2]=b;pairs[filled+3]=j;filled+=4}
  }
 }
 return filled
}
/** How far apart are two poses of a loc?
 * @param {Float64Array} x - joints in the first pose, 3 per joint [mm]
 * @param {Float64Array} y - joints in the second pose [mm]
 * @returns {number} largest way of a joint [mm]
 * @equation largest |x(j) - y(j)|
 * @source geometry
 * @limits none
 */
function farthest(x,y){
 let most=0
 for(let i=0;i<x.length;i+=3){const a=x[i]-y[i],b=x[i+1]-y[i+1],c=x[i+2]-y[i+2],d=a*a+b*b+c*c;if(d>most)most=d}
 return sqrt(most)
}

/** Are all numbers of a list real numbers?
 * @param {Float64Array} list - any numbers [none]
 * @returns {boolean} false when one is infinite or no number
 * @equation x - x = 0 only for real numbers
 * @source arithmetic of floating point numbers (IEEE 754)
 * @limits none
 */
function sound(list){let sum=0;for(let i=0;i<list.length;i++)sum+=list[i]-list[i];return sum===0}

/** Turns a unit quaternion into a matrix.
 * @param {number[]} q - x, y, z, w [none]
 * @returns {Float64Array} nine numbers, row by row [none]
 * @equation rotation matrix of a unit quaternion
 * @source geometry
 * @limits none
 */
export function matrixOf(q){
 let [x,y,z,w]=q
 const size=sqrt(x*x+y*y+z*z+w*w)||1 // not a limit: guards 0/0
 x/=size;y/=size;z/=size;w/=size
 return Float64Array.of(1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y))
}

// ---------------------------------------------------------------- all locs together

const near=[0,0,0,0,0,0,0],force=[0,0,0],spot=[0,0,0],lifted=[0,0,0],footing=new Float64Array(9)
/** Movement of a root that has not moved.
 * @type {object} {origin, shift, matrix}, see `rootOf` in index.js [mm, none]
 * @equation no shift, no turn
 * @source this file
 * @limits none
 */
const still={origin:[0,0,0],shift:[0,0,0],matrix:[1,0,0,0,1,0,0,0,1]}

/** Copy of the movement of a root. The scalp goes on writing into its own.
 * @param {object} at - movement of the root, see `rootOf` in index.js
 * @param {number[]} at.origin - point about which it turns [mm]
 * @param {number[]} at.shift - movement of that point [mm]
 * @param {number[]} at.matrix - turn, nine numbers by rows [none]
 * @returns {object} the same numbers in lists of their own [mm, none]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
const seatOf=({origin,shift,matrix})=>({origin:Array.from(origin),shift:Array.from(shift),matrix:Array.from(matrix)})
/** Moves a point along with a root.
 * @param {object} at - movement of the root
 * @param {number[]} at.origin - point about which it turns [mm]
 * @param {number[]} at.shift - movement of that point [mm]
 * @param {number[]} at.matrix - turn, nine numbers by rows [none]
 * @param {ArrayLike<number>} x - points, 3 per point [mm]
 * @param {number} a - 3 x number of the point [none]
 * @param {number[]} out - receives the place [mm]
 * @returns {number[]} out [mm]
 * @equation origin + shift + matrix (x - origin)
 * @source `rootOf` in index.js
 * @limits none
 */
function carried({origin:o,shift:d,matrix:M},x,a,out){
 const p=x[a]-o[0],q=x[a+1]-o[1],r=x[a+2]-o[2]
 for(let c=0;c<3;c++)out[c]=o[c]+d[c]+M[3*c]*p+M[3*c+1]*q+M[3*c+2]*r
 return out
}
/** Takes a point back to where it was before its root moved.
 * @param {object} at - movement of the root
 * @param {number[]} at.origin - point about which it turns [mm]
 * @param {number[]} at.shift - movement of that point [mm]
 * @param {number[]} at.matrix - turn, nine numbers by rows [none]
 * @param {number[]} p - the point, changed in place [mm]
 * @returns {number[]} p [mm]
 * @equation origin + matrix^T (p - origin - shift)
 * @source `carried`
 * @limits none
 */
function takenBack({origin:o,shift:d,matrix:M},p){
 const x=p[0]-o[0]-d[0],y=p[1]-o[1]-d[1],z=p[2]-o[2]-d[2]
 for(let c=0;c<3;c++)p[c]=o[c]+M[c]*x+M[3+c]*y+M[6+c]*z
 return p
}
/** How far a root has turned between two moments.
 * @param {object} at - its movement now
 * @param {number[]} at.matrix - turn now, nine numbers by rows [none]
 * @param {object} from - its movement then; from rest when left out
 * @param {number[]} from.matrix - turn then [none]
 * @returns {number} angle, exact for small ones [rad]
 * @equation largest number beside the diagonal of (matrix now) (matrix then)^T
 * @source geometry
 * @limits none
 */
function turnOf({matrix:B},{matrix:A}=still){
 let most=0
 for(let r=0;r<3;r++)for(let c=0;c<3;c++)if(r!==c)most=max(most,abs(B[3*r]*A[3*c]+B[3*r+1]*A[3*c+1]+B[3*r+2]*A[3*c+2])) // not a limit: the largest one is the answer
 return most
}
/** Does a loc lie exactly where its root puts it?
 * @param {object} strand - guide of the loc
 * @param {number[][]} strand.line - its points now [mm]
 * @param {number[][]} strand.rest - its points at rest [mm]
 * @param {(object|null)} at - movement of its root, null when it has not moved [mm, none]
 * @returns {boolean} true when no point is off by more than 0.000001 mm [none]
 * @equation largest |line - carried(rest)| over all points and axes
 * @source this file
 * @limits none
 */
export function atHome({line,rest},at){
 const seat=at??still,p=[0,0,0] // not a limit: null stands for a root that has not moved
 return line.every((x,j)=>{carried(seat,rest[j],0,p);return x.every((v,c)=>abs(v-p[c])<1e-6)})
}

/** Piece of a rod on which one of its places lies.
 * @param {number} p - 2 j for joint j, 2 j - 1 for the middle of the piece before it [none]
 * @returns {number} number of the piece, named after its outer joint; the first joint lies on the first piece [none]
 * @equation joint j and the middle before it lie on piece j
 * @source this file
 * @limits none
 */
const pieceOf=p=>p?(p+1)>>1:1 // not a limit: the first joint has no piece before it
/** Where the places of a rod lie on their pieces.
 * @param {Rod} rod - the loc [none]
 * @param {number} rod.n - number of its last joint [none]
 * @param {number} rod.first - where the loc begins on its first piece [share]
 * @param {number} rod.last - where it ends on its last piece [share]
 * @returns {Float64Array} one share per place: 0 at the inner joint of the piece, 1 at the outer one [share]
 * @equation 1 for a joint and 1/2 for the middle of a piece; on a piece that is there from a to b they are b and (a + b) / 2, and a for the first place
 * @source this file
 * @limits rod-end
 */
function sharesOf({n,first,last}){
 const out=new Float64Array(2*n+2)
 for(let p=0;p<=2*n;p++){
  const j=pieceOf(p),from=j===1?first:0,to=j===n?last:1
  out[p]=p===0?from:p&1?(from+to)/2:to
 }
 return out
}
/** What a loc is made of in the resting pose of a case.
 * @param {object} options - the case [see below]
 * @param {object} options.base - {gravity, stiffness, density} with which the resting pose was made [m/s2, none, kg/m3]
 * @param {object} options.scalp - settings of the scalp, see `Rods` [as in evidence.js]
 * @returns {object} {density: weight per volume, water included [kg/m3]; gravity: pull of the earth [m/s2]; bending(radius): stiffness against bending [N mm2]; water: how much heavier water makes a loc [ratio]}
 * @equation density x (1 + (wetWeight - 1) wetness); firmness x `locStiffness`
 * @source `locStiffness` in carry.js, wetWeight in evidence.js
 * @limits rod-stiffness
 */
export function makeup({base,scalp}){
 const square=hairSquare(scalp),firm=firmness(base.stiffness),water=1+(fixed.wetWeight-1)*scalp.wetness
 /** Stiffness of a loc against bending in the resting pose.
  * @param {number} radius - its radius [mm]
  * @returns {number} stiffness [N mm2]
  * @equation firmness x `locStiffness`
  * @source `locStiffness` in carry.js
  * @limits rod-stiffness
  */
 const bending=radius=>firm*locStiffness({radius,square,density:base.density/1000},scalp)
 return {density:base.density*water,gravity:base.gravity,bending,water}
}
/** First loc of the group to which a loc belongs.
 * @param {Rod} rod - the loc [none]
 * @returns {Rod} the same one for all locs of a group [none]
 * @equation follows `group` to its end and shortens the way
 * @source union of sets with path halving (Tarjan)
 * @limits none
 */
const headOf=rod=>{while(rod.group!==rod){rod.group=rod.group.group;rod=rod.group}return rod}

/** Push of a neighbour that carried a loc at rest.
 * @param {object} one - entry of `rests` of bed.js: {j, s: piece and share along it [none]; at, way: a place of the neighbour [mm] and its direction [none]; wide: distance from it at rest [mm]; S: push at rest [N]}
 * @param {Float64Array} x - joints of the loc now, 3 numbers each [mm]
 * @param {number[]} f - receives the force on the loc [N]
 * @param {number[]} k - receives its stiffness: xx, xy, yy, xz, yz, zz [N/mm]
 * @returns {boolean} false when they no longer touch: then f and k stay as they are
 * @equation push = S min(most, 1 - (d - wide) / give), straight away from the line through `at` along `way`; d = distance from that line
 * @source bed.js
 * @limits bed-place
 */
export function restPush({j,s,at,way,wide:room,S},x,f,k){
 const {give,most}=choices.rest,a=3*j,p=x[a-3]+s*(x[a]-x[a-3])-at[0],q=x[a-2]+s*(x[a+1]-x[a-2])-at[1],r=x[a-1]+s*(x[a+2]-x[a-1])-at[2],along=p*way[0]+q*way[1]+r*way[2],u=p-along*way[0],v=q-along*way[1],w=r-along*way[2],far=sqrt(u*u+v*v+w*w),part=1-(far-room)/give
 if(!(part>0&&far>0))return false
 const g=(part<most?S/give:0)/(far*far),N=S*min(most,part)/far // not a limit: see bed-place
 k[0]=g*u*u;k[1]=g*u*v;k[2]=g*v*v;k[3]=g*u*w;k[4]=g*v*w;k[5]=g*w*w
 f[0]=N*u;f[1]=N*v;f[2]=N*w
 return true
}

/** All locs of a case in motion. */
export class Rods{
 /** Makes a rod of every loc on show.
  * @param {object} options - the case [see below]
  * @param {object[]} options.strands - guides: id, L, line, rest, r, radii, velocity, roll, and for a loc that was cut ends, drawn, loose and spin, see `Rod`; `step` moves them [mm]
  * @param {object} options.settings - settings of the case, read again in every step: gravity, stiffness, damping, density [m/s2, none, none, kg/m3]
  * @param {object} options.base - {gravity, stiffness, density}: the same settings when the resting pose was made [m/s2, none, kg/m3]
  * @param {object} options.scalp - settings of the scalp: hairWide, hairThin, hairSpread, hairModulus, wetness, weakShare, locBend, locFriction [as in evidence.js]
  * @param {(object|null)} options.facade - the living skin, {lift(p, out), rootOf(id), neckOf(id), stirs(id), most}, see host.js; null for a head that does not give way [none]
  * @param {object} options.ground - skin contact, result of `ground` in sim-engine.js [none]
  * @param {object[]} options.links - ties between locs that grow into each other, result of `links` in sim-engine.js [none]
  * @param {Function} options.stemOf - length of a loc that belongs to its neck, stemOf(guide) [mm]
  * @param {(Function|null)} options.holdOf - how firmly the root hairs of a loc hold it, holdOf(guide) = {at, tip, spin}, see `rootHold` in carry.js, or null for a loc whose stem stands still; left out when all of them do [mm, N mm/rad]
  * @param {(Function|null)} options.bedOf - what carries a loc at rest, bedOf(guide) = {support, rests, skin}, see `layBed` in bed.js, or null for a loc that carries its own weight; left out when all of them do [N, mm]
  * @returns {Rods} all locs at rest
  * @equation see `Rod`
  * @source this file
  * @limits rod-rest, rod-stem, rod-stiffness
  */
 constructor({strands,settings,base,scalp,facade=null,ground,links=[],stemOf,holdOf=null,bedOf=null}){
  // still: only what a hand touches moves, everything else keeps the place where it lies. upright: the locs of a turned head hang as if it stood upright; a part that came off falls straight down all the same. Both belong to a case that stands still, see `advance` in simulation.js.
  this.still=this.upright=false
  Object.assign(this,{strands,settings,base:{...base},scalp,facade,ground,links})
  // Friction between locs and on the skin, and how near places must be to be followed within a step. The search for the resting pose has its own, see hang.js.
  this.between=choices.between;this.onSkin=scalp.locFriction;this.guard=choices.guard
  // Below this distance also joints beside a piece count, see `corners`. In time one place for every two pieces is enough, because every piece of time is solved until nothing moves.
  this.corner=-Infinity
  this.rods=strands.map(strand=>new Rod(strand,strand.loose?0:stemOf(strand)))
  this.byId=new Map(this.rods.map(rod=>[rod.id,rod]))
  let places=0
  for(const rod of this.rods){
   const count=2*(rod.n+1),hold=rod.loose?null:holdOf?.(rod.strand)
   if(hold)rod.plant(hold)
   // Joint j has the place 2 j, the middle of the piece before it 2 j - 1. low: the first place that can touch anything.
   Object.assign(rod,{places,low:rod.loose?0:2*rod.solid+1,shares:sharesOf(rod),safe:rod.x.slice(),reach:rod.long.reduce((sum,x)=>sum+x,0),leaning:false,awake:false,settled:false,speed:0,change:0,body:null,seat:seatOf(still),bed:still,lay:null,laid:null,support:null,rests:null,list:[],air:Infinity,meets:[],due:0,busy:false,group:null,
    seen:rod.x.slice(),listed:rod.x.slice(),sizes:new Float64Array(4*(rod.n+1)),mean:[0,0,0],drift:[0,0,0],drifts:0,strays:0,renew:false,fresh:false,room:0,clear:new Float64Array(count).fill(-Infinity),
    sunk:new Float64Array(count),gap:new Float64Array(count).fill(Infinity),face:new Float64Array(3*count),from:new Float64Array(3*count),under:new Float64Array(3*count).fill(NaN),glide:new Float64Array(3*count),stuck:new Float64Array(3*count),
    stemFrom:new Float64Array(3*(rod.stem+1)),stemTo:new Float64Array(3*(rod.stem+1)),stemNow:new Float64Array(3*(rod.stem+1)),edgeFrom:[0,0,0],edgeTo:[0,0,0],edgeNow:[0,0,0],footFrom:new Float64Array(9),footTo:new Float64Array(9),footNow:new Float64Array(9),shifts:false})
   for(let p=rod.low;p<=2*rod.n;p++){this.spotOf(rod,rod.drawn,p,spot);rod.sunk[p]=ground.rest(spot,this.radiusOf(rod,p))}
   // What carries it at rest. Where that is the skin, the loc lies as deep in it as the push asks for.
   const bed=bedOf?.(rod.strand)
   if(bed){rod.support=bed.support;rod.rests=bed.rests;for(const {p,dent} of bed.skin)rod.sunk[p]=dent}
   places+=count
  }
  // Pairs of pieces: loc, piece, loc, piece. until: they cannot touch before both locs have moved so far on their paths.
  this.pairs=new Int32Array(4096);this.until=new Float64Array(1024);this.many=0;this.close=[];this.renew=[];this.paired=false;this.ways=new Float64Array(strands.length);this.moves=new Uint8Array(strands.length);this.contacts=[];this.used=0;this.overlap=0;this.inSkin=0;this.mended=0;this.held=new Map();this.stuck=new Map()
  this.ties=links.map(({a,i,s,b,j,u,stiff,ref})=>({A:this.rods[a],i,s,B:this.rods[b],j,u,stiff,ref}))
  // Groups of locs that have grown together, by the names of those that were in a round together. A head of three years makes about 40 of them with 10 MB.
  this.married=new Map()
  this.fit()
  this.reset()
 }
 /** Gives every rod its weight and stiffness: first those of the resting pose, which give its natural bend, then those of now.
  * @returns {undefined} fills mass, stiff and own of the rods
  * @equation mass x density now / density then; stiffness x firmness now / firmness then x density now / density then
  * @source this file
  * @limits rod-rest, rod-stiffness
  */
 fit(){
  const {base,settings,scalp}=this,{density,gravity,bending,water}=makeup(this),more=firmness(settings.stiffness)/firmness(base.stiffness),heavy=settings.density/base.density
  this.water=water
  for(const rod of this.rods)rod.fit(density,gravity,bending,ownWeight(rod.strand,scalp),ownStiffness(rod.strand,scalp),rod.support)
  for(const rod of this.rods){
   const own=ownWeight(rod.strand,scalp)
   // More hair in a loc of the same size makes it heavier and stiffer alike.
   if(heavy!==1&&!own){for(let j=0;j<=rod.n;j++)rod.mass[j]*=heavy;for(let k=rod.stem;k<rod.n;k++)rod.stiff[k]*=heavy}
   if(more!==1)for(let k=rod.stem;k<rod.n;k++)rod.stiff[k]*=more
  }
  this.set={gravity:settings.gravity,stiffness:settings.stiffness,density:settings.density}
 }
 /** Total mass of the locs.
  * @returns {number} mass [kg]
  * @equation sum over all joints
  * @source this file
  * @limits none
  */
 get massKg(){let sum=0;for(const rod of this.rods)for(const m of rod.mass)sum+=m*1000;return sum}
 /** Has everything come to rest?
  * @returns {boolean} true when no loc is awake [none]
  * @equation none, bookkeeping
  * @source `doze`
  * @limits rod-sleep
  */
 get quiet(){return this.rods.every(rod=>!rod.awake)}
 /** Which part of a loc moves with its neck as one body.
  * @param {string} id - name of the loc [none]
  * @returns {number} number of the last joint of that part, 0 for a loc that is not here [none]
  * @equation see `Rod`
  * @source this file
  * @limits rod-stem
  */
 stemOf(id){return this.byId.get(id)?.stem??0} // not a limit: a loc that is not here has no such part
 /** Place of a joint or of the middle of a piece. At a cut end: place of the end, and the middle of what is there of its piece.
  * @param {Rod} rod - the loc [none]
  * @param {Float64Array} x - one of its poses, 3 per joint [mm]
  * @param {number} p - 2 j for joint j, 2 j - 1 for the middle of the piece before it [none]
  * @param {number[]} out - receives the place [mm]
  * @returns {number[]} out [mm]
  * @equation inner joint + share x way to the outer joint, shares from `sharesOf`
  * @source this file
  * @limits rod-end
  */
 spotOf(rod,x,p,out){
  const a=3*pieceOf(p),s=rod.shares[p]
  if(s===.5)for(let c=0;c<3;c++)out[c]=(x[a+c]+x[a-3+c])/2
  else if(s===1)for(let c=0;c<3;c++)out[c]=x[a+c]
  else for(let c=0;c<3;c++)out[c]=x[a-3+c]+s*(x[a+c]-x[a-3+c])
  return out
 }
 /** Radius of the loc at such a place.
  * @param {Rod} rod - the loc [none]
  * @param {Float64Array} rod.r - its radii at the joints [mm]
  * @param {Float64Array} rod.shares - where its places lie on their pieces [share]
  * @param {number} p - as in `spotOf` [none]
  * @returns {number} radius [mm]
  * @equation straight between two joints
  * @source this file
  * @limits none
  */
 radiusOf({r,shares},p){const j=pieceOf(p),s=shares[p];return s===.5?(r[j]+r[j-1])/2:s===1?r[j]:r[j-1]+s*(r[j]-r[j-1])}

 // ---- Start and end ----

 /** Takes the pose of the guides over.
  * @param {number[]} position - place of the head [mm]
  * @param {number[]} quaternion - turn of the head, x, y, z, w [none]
  * @param {boolean} runs - true for a case that runs: only a loc that lies exactly in its place sleeps; false for one that stands still: only a loc with a speed is awake [none]
  * @returns {undefined} changes the rods
  * @equation none, bookkeeping
  * @source this file
  * @limits rod-sleep
  */
 reset(position=[0,0,0],quaternion=[0,0,0,1],runs=false){
  this.position=Array.from(position);this.turn=Array.from(quaternion)
  this.head={matrix:matrixOf(quaternion),origin:[position[0]+middle[0],position[1]+middle[1],position[2]+middle[2]]}
  this.still=!runs
  for(const rod of this.rods){
   rod.clear.fill(-Infinity)
   const {strand:h,n}=rod,at=seatOf(this.facade?.rootOf(rod.id)??still) // not a limit: a root that has not moved
   for(let j=0;j<=n;j++)for(let c=0;c<3;c++)rod.x[3*j+c]=h.line[j][c]
   if(h.velocity?.length===3*(n+1))rod.v.set(h.velocity);else rod.v.fill(0)
   rod.neck=rod.tail=null;rod.spin=h.spin??0;rod.hand=h.hand?.slice()??null;rod.seat=at;rod.nudged=rod.written=false // not a limit: a loc without a saved spin has none, and one that no hand holds has no hand
   this.arise(rod,!rod.loose&&atHome(h,at))
   this.untwist(rod,at);this.roll(rod,h.roll??null) // not a limit: a loc without a saved twist has none
   if(!rod.awake)this.lie(rod)
  }
  this.fresh=true;this.paired=false;this.was=this.still;this.ran=false;this.stuck.clear()
 }
 /** Decides from place and speed of a loc whether it sleeps. What it did in the step before is forgotten.
  * @param {Rod} rod - the loc [none]
  * @param {boolean} home - true when it lies exactly in its place [none]
  * @returns {undefined} sets speed, settled and awake
  * @equation none, bookkeeping
  * @source this file
  * @limits rod-sleep
  */
 arise(rod,home){
  this.pace(rod)
  rod.settled=home&&!rod.speed&&turnOf(rod.seat)<choices.sleep.turn
  rod.awake=rod.speed>0||!this.still&&!rod.settled
  rod.pull.fill(0);rod.change=0;rod.gap.fill(Infinity);rod.under.fill(NaN);rod.stuck.fill(0)
 }
 /** Does the resting pose not hold as the case stands now, so that every loc has to move first?
  * @returns {boolean} true when gravity, stiffness or weight differ from those of the resting pose, or the head leans and the locs feel it [none]
  * @equation none, comparison
  * @source this file
  * @limits rod-rest
  */
 get leans(){
  const {settings,base,upright,turn}=this
  return settings.gravity!==base.gravity||settings.stiffness!==base.stiffness||settings.density!==base.density||!upright&&turn.slice(0,3).some(x=>abs(x)>1e-12)
 }
 /** Writes speed and twist of the rods into the guides, so that a saved case goes on in the same way. From here on the rods know no more than a case that is opened from this state.
  * @returns {undefined} fills velocity and roll of the guides, and for a part without a root its spin and the place of the hand that holds it; a loc that sleeps in its place has neither
  * @equation roll of a piece = angle between its own direction and the one carried from the root without twist; of a part without a root from its first piece on, see `untwist`
  * @source Bishop 1975
  * @limits none
  */
 checkpoint(){
  this.fresh=true;this.paired=false;this.ran=false;this.stuck.clear()
  for(const rod of this.rods){
   const {strand:h,n,stem,across}=rod
   this.arise(rod,rod.settled)
   delete h.roll
   if(rod.settled){delete h.velocity;this.untwist(rod,rod.seat);this.lie(rod);continue}
   const own=across.slice(),angles=new Array(n+1).fill(0)
   h.velocity=Array.from(rod.v)
   if(rod.loose){
    h.spin=rod.spin=rod.tail?.spin??rod.spin;rod.neck=rod.tail=null // not a limit: a part that sleeps has no free end at the moment
    if(rod.hand)h.hand=rod.hand.slice();else delete h.hand
   }
   this.untwist(rod,rod.seat)
   let most=0
   for(let j=rod.loose?1:rod.roots?stem:stem+1;j<=n;j++){
    const a=3*j,x=rod.x,dx=x[a]-x[a-3],dy=x[a+1]-x[a-2],dz=x[a+2]-x[a-1],d=sqrt(dx*dx+dy*dy+dz*dz)
    const px=across[a],py=across[a+1],pz=across[a+2],qx=own[a],qy=own[a+1],qz=own[a+2]
    angles[j]=atan2(((py*qz-pz*qy)*dx+(pz*qx-px*qz)*dy+(px*qy-py*qx)*dz)/d,px*qx+py*qy+pz*qz)
    most=max(most,abs(angles[j])) // not a limit: asks whether there is any twist
   }
   if(most>1e-9){h.roll=angles;this.roll(rod,angles)}
   if(!rod.awake)this.lie(rod)
  }
 }
 /** Works out how fast a loc is from the speeds of its joints.
  * @param {Rod} rod - the loc [none]
  * @returns {undefined} sets speed [mm/s]
  * @equation largest speed in the room
  * @source this file
  * @limits none
  */
 pace(rod){let most=0;for(let i=0;i<rod.v.length;i+=3)most=max(most,rod.v[i]**2+rod.v[i+1]**2+rod.v[i+2]**2);rod.speed=sqrt(most)} // not a limit: the fastest joint is the answer
 /** Gives the pieces of a rod directions that are carried from its root without twist.
  * @param {Rod} rod - the loc in its pose x [none]
  * @param {object} at - movement of its root, {origin, shift, matrix} [mm, none]
  * @returns {undefined} fills across
  * @equation see `Rod.frame`; the stem turns with the root, and where it has turned on its root hairs as well, its direction is carried round that bend. A part without a root gets the directions of `Rod.frame`, which follow from its shape alone
  * @source Bishop 1975
  * @limits none
  */
 untwist(rod,at){
  const {x,across,home,stem,n}=rod,M=at.matrix,from=[0,0,0],to=[0,0,0]
  if(rod.loose&&!rod.neck){rod.frame(across);return}
  for(let j=1;j<=n;j++){
   const a=3*j,dx=x[a]-x[a-3],dy=x[a+1]-x[a-2],dz=x[a+2]-x[a-1],d=sqrt(dx*dx+dy*dy+dz*dz)
   to[0]=dx/d;to[1]=dy/d;to[2]=dz/d
   if(j<=stem)for(let c=0;c<3;c++)across[a+c]=M[3*c]*home[a]+M[3*c+1]*home[a+1]+M[3*c+2]*home[a+2]
   else{for(let c=0;c<3;c++)across[a+c]=across[a-3+c];carryAcross(across,a,from,to,0)}
   if(rod.roots&&j===stem){
    this.footAt(rod,at,footing)
    for(let c=0;c<3;c++){from[c]=footing[3+c];across[a+c]=footing[6+c]}
    carryAcross(across,a,from,to,0)
    for(let i=3*rod.pin+3;i<a;i++)across[i]=across[a+i%3]
   }
   from[0]=to[0];from[1]=to[1];from[2]=to[2]
  }
 }
 /** What a stem that turns on its root hairs stands on, once its root has moved.
  * @param {Rod} rod - the loc [none]
  * @param {object} at - movement of its root, {origin, shift, matrix} [mm, none]
  * @param {Float64Array} out - receives place, way and direction across, see `foot` in `Rod` [mm, none]
  * @returns {Float64Array} out
  * @equation as `carried`; the directions only turn
  * @source geometry
  * @limits none
  */
 footAt({stance},at,out){
  const M=at.matrix
  carried(at,stance,0,spot)
  for(let c=0;c<3;c++){out[c]=spot[c];for(const q of [3,6])out[q+c]=M[3*c]*stance[q]+M[3*c+1]*stance[q+1]+M[3*c+2]*stance[q+2]}
  return out
 }
 /** Turns the pieces of a rod about themselves.
  * @param {Rod} rod - the loc [none]
  * @param {(number[]|null)} angles - turn of every piece; null for none [rad]
  * @returns {undefined} changes across
  * @equation see `carryAcross`
  * @source this file
  * @limits none
  */
 roll(rod,angles){
  if(!angles)return
  const {x,across,stem,n,loose}=rod,to=[0,0,0]
  for(let j=loose?1:rod.roots?stem:stem+1;j<=n;j++){
   const a=3*j,dx=x[a]-x[a-3],dy=x[a+1]-x[a-2],dz=x[a+2]-x[a-1],d=sqrt(dx*dx+dy*dy+dz*dz)
   to[0]=dx/d;to[1]=dy/d;to[2]=dz/d
   carryAcross(across,a,to,to,angles[j])
  }
 }

 // ---- One step ----

 /** Moves all locs on by one step of time.
  * @param {number} dt - length of the step [s]
  * @param {number[]} position - place of the head at its end [mm]
  * @param {number[]} quaternion - turn of the head at its end [none]
  * @param {(object|object[]|null)} grab - what a hand does, or several: {id, index, target, rope}: loc, joint and place of the hand; rope = hairs between hand and loc when the hand holds only them, see `springOf` in grip.js [none, none, mm]
  * @returns {undefined} moves the guides
  * @equation see `Rod.gather`; the head and the roots move evenly within the step
  * @source this file
  * @limits rod-time, rod-touch, rod-sleep
  */
 step(dt,position=[0,0,0],quaternion=[0,0,0,1],grab=null){
  if(!(dt>0))return
  this.ground.run(()=>this.pass(dt,position,quaternion,grab))
 }
 /** The step itself, while the living skin is at hand.
  * @param {number} dt - as in `step` [s]
  * @param {number[]} position - as in `step` [mm]
  * @param {number[]} quaternion - as in `step` [none]
  * @param {(object|object[]|null)} grab - as in `step` [none, none, mm]
  * @returns {undefined} moves the guides
  * @equation as `step`
  * @source this file
  * @limits as `step`
  */
 pass(dt,position,quaternion,grab){
  const {rods,settings,facade}=this,{parts}=choices,t=dt/parts
  const moving=position.some((x,k)=>x!==this.position[k])||quaternion.some((x,k)=>x!==this.turn[k])
  const {set}=this,changed=settings.gravity!==set.gravity||settings.stiffness!==set.stiffness||settings.density!==set.density,runs=this.was&&!this.still
  if(changed)this.fit()
  // In a case that runs everything answers to a new weight or stiffness. In one that stands still only what a hand touches.
  const all=moving||!this.still&&(changed||(this.fresh||runs)&&this.leans)
  this.fresh=false;this.was=this.still
  this.held=new Map()
  // from, to: way of the hand in this step. slid: what has slipped through the fingers in this piece of time; all: in the pieces before it. slips: may it slip at all?
  for(const one of grab?[grab].flat():[]){
   const rod=this.byId.get(one.id)
   if(!rod||!Number.isFinite(one.index)||!(one.index>0||rod.loose&&one.index===0)||one.target?.length!==3||!one.target.every(Number.isFinite))continue
   // A hand that has just taken the loc starts where it took it. A part without a root remembers itself where the hand was. Nobody tells it without a scalp, or when only hairs are held: then the hand is there already.
   const from=rod.loose?rod.hand??this.heldPlace(rod,one.index):facade?.handOf?.(one.id)??(facade?.handOf&&!one.rope?this.heldPlace(rod,one.index):null)
   this.held.set(rod,{...one,from,to:one.target,slid:0,all:0,slips:rod.loose||!!facade?.slips?.(one.id)})
  }
  for(const rod of rods){
   if(all||this.held.has(rod)||runs&&!rod.settled||!rod.awake&&facade?.stirs?.(rod.id)){rod.awake=true;rod.settled=false}
   // A loc that moves by itself or in a hand leads its neck. One without a neck of its own, and one that is turned by a hand, follows its root. A part without a root always leads itself.
   const neck=!rod.awake?null:rod.loose?this.freed(rod):rod.n>rod.stem?facade?.neckOf?.(rod.id)??null:null // not a limit: a head that does not give way has no necks
   if(neck){rod.take(neck);rod.shifts=false}
   else{rod.neck=null;rod.swing(true);this.follow(rod,facade?.rootOf(rod.id)??still)} // not a limit: a root that has not moved
  }
  if(rods.some(rod=>rod.awake)){
   for(const rod of rods)if(rod.awake)rod.safe.set(rod.x)
   this.look(dt)
   const fade=choices.fade*settings.damping,sign=quaternion.reduce((sum,x,k)=>sum+x*this.turn[k],0)<0?-1:1,p=this.position.slice(),q=this.turn.slice()
   for(let part=1;part<=parts;part++){
    const share=part/parts,from=this.head
    if(moving){
     const place=position.map((x,k)=>p[k]+share*(x-p[k])),turn=quaternion.map((x,k)=>q[k]+share*(sign*x-q[k]))
     this.head={matrix:matrixOf(turn),origin:place.map((x,k)=>x+middle[k])}
    }
    this.piece(t,share,{from,to:this.head},fade)
   }
   for(const [rod,grab] of this.held)if(rod.neck&&!rod.loose)facade.pulls?.(rod.id,this.pullOn(rod,grab))
   for(const rod of rods)if(rod.neck){const {neck,shift,turn,matrix}=rod;neck.put(shift,turn);if(!rod.loose)rod.seat=seatOf({origin:neck.origin,shift,matrix})}
   this.inSkin=this.sunkIn()
   this.doze()
   this.ran=true
  }
  this.position=Array.from(position);this.turn=Array.from(quaternion)
  if(moving)this.head={matrix:matrixOf(quaternion),origin:position.map((x,k)=>x+middle[k])}
  // The scalp remembers the hand on a loc. A part without a root does it itself.
  for(const rod of rods)if(rod.loose)rod.hand=this.held.get(rod)?.to.slice()??null // not a limit: nobody holds it
  for(const rod of rods)if(rod.awake||rod.shifts||rod.written){
   this.write(rod);rod.seen.set(rod.x)
   // One more time after it has fallen asleep.
   rod.written=rod.awake
  }
 }
 /** How deep are the locs in the skin?
  * @returns {number} largest dent under an awake loc, behind its stem [mm]
  * @equation largest - (gap + n . (place - place where the gap was measured))
  * @source `feel`
  * @limits none
  */
 sunkIn(){
  let most=0
  for(const rod of this.rods)if(rod.awake){
   const {gap,face,from,x}=rod
   for(let p=rod.low;p<=2*rod.n;p++)if(gap[p]!==Infinity){
    const a=3*p
    this.spotOf(rod,x,p,spot)
    most=max(most,-gap[p]-face[a]*(spot[0]-from[a])-face[a+1]*(spot[1]-from[a+1])-face[a+2]*(spot[2]-from[a+2])) // not a limit: 0 when no loc is in the skin
   }
  }
  return most
 }
 /** Finds out where the root of a loc goes in this step. A sleeping loc goes along with it.
  * @param {Rod} rod - the loc [none]
  * @param {object} at - movement of its root at the end of the step [mm, none]
  * @returns {undefined} fills stemFrom, stemTo, edgeFrom and edgeTo, or moves the sleeping loc
  * @equation see `carried`
  * @source `rootOf` in index.js
  * @limits rod-sleep
  */
 follow(rod,at){
  const {seat,stem,rest,x,home,across}=rod,A=seat.matrix,B=at.matrix
  let way=0
  for(let k=0;k<9;k++)way=max(way,abs(B[k]-A[k])*8)
  for(let c=0;c<3;c++)way=max(way,abs(at.shift[c]-seat.shift[c]))
  rod.shifts=way>0
  if(!rod.awake){
   if(!rod.shifts)return
   if(way<choices.sleep.way&&turnOf(at,rod.bed)<choices.sleep.turn){rod.seat=seatOf(at);this.lay(rod);return}
   rod.awake=true;rod.settled=false
  }
  if(rod.roots){
   rod.swing(true)
   this.footAt(rod,seat,rod.footFrom);this.footAt(rod,at,rod.footTo);rod.foot.set(rod.footFrom);rod.socket()
   if(rod.shifts)rod.seat=seatOf(at)
   return
  }
  for(let i=0;i<3*(stem+1);i++)rod.stemFrom[i]=x[i]
  for(let j=0;j<=stem;j++){carried(at,rest,3*j,spot);for(let c=0;c<3;c++)rod.stemTo[3*j+c]=spot[c]}
  const a=3*stem
  for(let c=0;c<3;c++){rod.edgeFrom[c]=across[a+c];rod.edgeTo[c]=B[3*c]*home[a]+B[3*c+1]*home[a+1]+B[3*c+2]*home[a+2]}
  if(rod.shifts)rod.seat=seatOf(at)
 }
 /** Remembers how a loc lies when it falls asleep.
  * @param {Rod} rod - the loc, asleep [none]
  * @returns {undefined} fills bed, lay and laid: movement of its root, points and directions as they are with the root at rest; a loc in its place needs only the bed
  * @equation see `takenBack`
  * @source this file
  * @limits none
  */
 lie(rod){
  if(rod.settled){rod.bed=still;rod.lay=rod.laid=null;return}
  const {x,across,n,seat}=rod,M=seat.matrix
  rod.bed=seat
  rod.lay=new Float64Array(3*(n+1));rod.laid=new Float64Array(3*(n+1))
  for(let j=0;j<=n;j++){
   const a=3*j
   for(let c=0;c<3;c++)spot[c]=x[a+c]
   rod.lay.set(takenBack(seat,spot),a)
   for(let c=0;c<3;c++)rod.laid[a+c]=M[c]*across[a]+M[3+c]*across[a+1]+M[6+c]*across[a+2]
  }
 }
 /** Puts a sleeping loc where its root has taken it.
  * @param {Rod} rod - the loc [none]
  * @returns {undefined} fills x and across
  * @equation see `carried`
  * @source this file
  * @limits none
  */
 lay(rod){
  const {x,across,n,seat}=rod,M=seat.matrix,from=rod.lay??rod.rest,own=rod.laid??rod.home // not a limit: a loc in its place lies as at rest
  for(let j=0;j<=n;j++){
   const a=3*j
   carried(seat,from,a,spot)
   for(let c=0;c<3;c++)x[a+c]=spot[c]
   if(j)for(let c=0;c<3;c++)across[a+c]=M[3*c]*own[a]+M[3*c+1]*own[a+1]+M[3*c+2]*own[a+2]
  }
 }
 /** Looks before a step which pieces of two locs could touch in it, and wakes locs that lean on an awake one.
  * @param {number} dt - length of the step [s]
  * @returns {undefined} brings pairs up to date where the list has grown too old
  * @equation see `stale`
  * @source neighbour list with a margin, as Verlet 1967 used it for molecules
  * @limits rod-touch
  */
 look(dt){
  const {rods,pairs,moves}=this
  // What has moved a loc between two steps: its root, a hand that let go, a clock that was stopped.
  for(const rod of rods)rod.path+=farthest(rod.x,rod.seen)
  if(!this.paired)this.pair(dt,rods)
  else{
   for(const rod of rods)rod.fresh=false
   // One that is looked at again may show that its neighbour is due as well. After three such turns all are looked at.
   for(let turn=0;this.stale(dt).length;turn++){
    const all=turn===3||this.renew.length>rods.length/3 // not a limit: then nothing is saved by looking at some only
    this.pair(dt,all?rods:this.renew)
    if(all)break
    for(const rod of this.renew)rod.fresh=true
   }
  }
  // A loc that came to rest somewhere else may lean on one that now moves.
  let woken=false
  for(let a=0;a<rods.length;a++)moves[a]=rods[a].awake?2:rods[a].settled?1:0
  for(let q=0,end=4*this.many;q<end;q+=4){
   if(moves[pairs[q]]+moves[pairs[q+2]]!==2||moves[pairs[q]]===1)continue
   const A=rods[pairs[q]],B=rods[pairs[q+2]]
   // One that hardly moves wakes it only when it presses on it or gives way under it, see `meet`.
   if(A.awake===B.awake||!((A.awake?A:B).speed>choices.sleep.speed))continue
   const i=pairs[q+1],j=pairs[q+3],a=3*i,b=3*j,x=A.x,y=B.x
   let far=0
   for(let c=0;c<3;c++)far+=(x[a+c]+x[a-3+c]-y[b+c]-y[b-3+c])**2/4
   if(far<((A.long[i]+B.long[j])/2+max(A.r[i],A.r[i-1])+max(B.r[j],B.r[j-1])+choices.near+(A.speed+B.speed)*dt)**2){this.wake(A.awake?B:A);woken=true}
  }
  for(const {A,B} of this.ties)if(A.awake!==B.awake&&(this.held.has(A)||this.held.has(B)||A.speed>choices.sleep.speed||B.speed>choices.sleep.speed)){this.wake(A.awake?B:A);woken=true}
  if(woken)this.look(dt)
 }
 /** Which locs have moved so far that a pair they are part of could touch in this step without being in the list?
  * @param {number} dt - length of the step [s]
  * @returns {Rod[]} those that have to be looked at again: of two that have come too close, the one that has moved more against the rest, or the one that was not looked at in this step [none]
  * @equation a pair holds as long as |m - m'| + e + e' + ways in this step <= both rooms, m = mean movement of a loc since it was listed, e = largest movement of a joint against that. Locs that were more than `choices.apart` from each other are left out, as long as none has moved by a third of that
  * @source this file: only how two locs move against each other matters, and with a gliding scalp all move alike
  * @limits rod-touch
  */
 stale(dt){
  const {rods,close,renew}=this,all=[0,0,0]
  renew.length=0
  for(const rod of rods){
   const {x,listed,mean,n}=rod
   mean.fill(0)
   for(let i=0;i<x.length;i++)mean[i%3]+=(x[i]-listed[i])/(n+1)
   let most=0
   for(let i=0;i<x.length;i+=3)most=max(most,(x[i]-listed[i]-mean[0])**2+(x[i+1]-listed[i+1]-mean[1])**2+(x[i+2]-listed[i+2]-mean[2])**2)
   rod.strays=sqrt(most)+(rod.awake?rod.speed*dt:0)-rod.room
   rod.renew=!rod.fresh&&rod.strays+rod.room+sqrt(mean[0]**2+mean[1]**2+mean[2]**2)>choices.apart/3
   if(rod.renew)renew.push(rod)
   for(let c=0;c<3;c++)all[c]+=mean[c]/rods.length
  }
  for(let k=0;k<close.length;k+=2){
   const A=rods[close[k]],B=rods[close[k+1]]
   if(A.renew||B.renew)continue
   const p=A.mean,q=B.mean,left=-A.strays-B.strays
   if(left>=0&&(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2<=left*left)continue
   const one=A.fresh?B:B.fresh||A.strays+sqrt((p[0]-all[0])**2+(p[1]-all[1])**2+(p[2]-all[2])**2)>B.strays+sqrt((q[0]-all[0])**2+(q[1]-all[1])**2+(q[2]-all[2])**2)?A:B
   one.renew=true;renew.push(one)
  }
  return renew
 }
 /** Lists the pairs of pieces that could touch before their locs are looked at again.
  * @param {number} dt - length of the step [s]
  * @param {Rod[]} which - locs that are looked at, all others keep their pairs with each other [none]
  * @returns {undefined} fills pairs, until and close: pairs of locs that are not far apart; sets room and listed of these locs
  * @equation middles of two pieces closer than their half lengths, radii, rooms and `choices.near` together; room of a loc = 1 mm, or its way in three steps. Six pieces in a row lie in one ball, and only pieces of balls that come close enough are compared. Every loc is seen where it was when it was last listed; one that is listed later is moved back by what its neighbours have moved since
  * @source this file; balls around parts of a body as a first test (Ericson, Real-Time Collision Detection, 2005, chapter 6)
  * @limits rod-touch: two locs that come closer than that within one step meet one step later
  */
 pair(dt,which){
  const {rods,close,moves}=this,six=choices.ball,all=which===rods,count=rods.length
  let {pairs,until}=this
  const balls=this.balls??=rods.flatMap((rod,a)=>Array.from({length:ceil(rod.n/six)},(_,k)=>({a,rod,from:k*six+1,to:min(rod.n,(k+1)*six)}))),many=balls.length,B=this.ballSpace??=new Float64Array(4*many),beside=this.beside??=new Uint8Array(count) // not a limit: the last ball ends with the loc
  for(const rod of rods){rod.drift.fill(0);rod.drifts=0;if(all)rod.renew=true}
  // What stays: pairs of two locs that both keep their place in the list.
  let filled=0,found=0
  if(!all){
   for(let a=0;a<count;a++)moves[a]=rods[a].renew?1:0
   for(let q=0,end=4*this.many;q<end;q+=4){
    if(moves[pairs[q]]||moves[pairs[q+2]])continue
    until[filled/4]=until[q/4]
    pairs[filled]=pairs[q];pairs[filled+1]=pairs[q+1];pairs[filled+2]=pairs[q+2];pairs[filled+3]=pairs[q+3];filled+=4
   }
   for(let k=0;k<close.length;k+=2){
    const P=rods[close[k]],Q=rods[close[k+1]]
    if(!P.renew&&!Q.renew){close[found++]=close[k];close[found++]=close[k+1];continue}
    if(P.renew===Q.renew)continue
    const one=P.renew?P:Q,{mean}=P.renew?Q:P
    one.drifts++
    for(let c=0;c<3;c++)one.drift[c]+=mean[c]
   }
  }
  const kept=filled/4
  for(const {x,r,n,long,listed,sizes,drift,drifts} of which){
   for(let i=0;i<x.length;i++)listed[i]=x[i]-(drifts?drift[i%3]/drifts:0)
   for(let i=1;i<=n;i++){for(let c=0;c<3;c++)sizes[4*i+c]=(listed[3*i+c]+listed[3*i-3+c])/2;sizes[4*i+3]=long[i]/2+max(r[i],r[i-1])}
  }
  for(const rod of which)rod.room=max(choices.room,rod.awake?3*rod.speed*dt:0) // not a limit: a slow loc has a room as well
  for(let k=0;k<many;k++){
   const {rod:{listed:x,r,room,renew},from,to}=balls[k],q=4*k
   if(!renew)continue
   let X=0,Y=0,Z=0,far=0
   for(let j=from-1;j<=to;j++){X+=x[3*j];Y+=x[3*j+1];Z+=x[3*j+2]}
   const n=to-from+2;X/=n;Y/=n;Z/=n
   for(let j=from-1;j<=to;j++)far=max(far,sqrt((x[3*j]-X)**2+(x[3*j+1]-Y)**2+(x[3*j+2]-Z)**2)+r[j])
   B[q]=X;B[q+1]=Y;B[q+2]=Z;B[q+3]=far+room+choices.near/2
  }
  for(let k=0,next=0;k<many;k=next){
   const {a,rod:A}=balls[k]
   next=k
   while(next<many&&balls[next].a===a)next++
   if(!A.renew)continue
   beside.fill(0)
   for(let own=k;own<next;own++){
    const p=4*own,X=B[p],Y=B[p+1],Z=B[p+2],R=B[p+3],{from,to}=balls[own]
    // Two locs that are both looked at are compared once, when the first of them has its turn.
    for(let m=all?next:0;m<many;m++){
     const q=4*m,dx=X-B[q],dy=Y-B[q+1],dz=Z-B[q+2],reach=R+B[q+3],far=dx*dx+dy*dy+dz*dz
     if(far>=(reach+choices.apart)**2)continue
     const {a:b,rod:C,from:first,to:last}=balls[m]
     if(b===a||b<a&&C.renew)continue
     beside[b]=1
     if(far>=reach*reach)continue
     if(filled+4*six*six>pairs.length){const old=pairs;pairs=this.pairs=new Int32Array(2*old.length);pairs.set(old);const was=until;until=this.until=new Float64Array(pairs.length/4);until.set(was)} // not a limit: the list grows
     filled=listNear(A,a,from,to,C,b,first,last,pairs,filled)
    }
   }
   for(let b=0;b<count;b++)if(beside[b]){close[found++]=a;close[found++]=b}
  }
  this.many=filled/4;close.length=found
  until.fill(-Infinity,kept)
  this.paired=true
 }
 /** Moves the awake locs on by one piece of time.
  * @param {number} t - length of the piece of time [s]
  * @param {number} share - part of the step that has passed at its end [share]
  * @param {object} head - {from, to}, see `Rod.begin` [none, mm]
  * @param {number} fade - how long a bend goes on giving way [s]
  * @returns {undefined} moves the rods
  * @equation every loc is solved for itself, then the forces between locs that touch are found for the whole group at once (`together`); repeated with the new shapes until nothing moves any more
  * @source Newton's method on the implicit Euler step; the forces between the locs by elimination of the locs (Schur complement)
  * @limits rod-rounds, rod-calm, rod-touch
  */
 piece(t,share,head,fade){
  const {rods,settings}=this,N=head.to.matrix,g=settings.gravity*1000,truly=[-N[6]*g,-N[7]*g,-N[8]*g],down=this.upright?[0,0,-g]:truly
  /** Drag of the air on a joint over its mass and its speed.
   * @param {number} speed - speed of the joint across the loc [mm/s]
   * @param {number} radius - radius of the loc there; the first joint of a loc can have none [mm]
   * @param {number} own - weight per length of the loc over its radius [t/mm2]
   * @returns {number} share of this speed that the air takes per second [1/s]
   * @equation c rho_air v / (pi r rho): drag of a cylinder across its way, c rho_air r v^2 per length, over its mass per length, pi r^2 rho, and over v
   * @source `air` and `airDensity` in `choices`
   * @limits rod-air
   */
  const drag=(speed,radius,own=PI*radius*settings.density*this.water*1e-12)=>radius>0?choices.air*choices.airDensity*speed/own:0 // not a limit: a joint without width has no air around it
  // The hairs of a part without a root have no root to swing about: see rod-loose.
  const sway=choices.sway*settings.damping
  for(const rod of rods){
   if(!rod.awake)continue
   const {stemFrom,stemTo,stemNow,edgeFrom,edgeTo,edgeNow,footFrom,footTo,footNow,swings}=rod
   if(rod.shifts&&swings){for(let i=0;i<9;i++)footNow[i]=footFrom[i]+share*(footTo[i]-footFrom[i]);squareUp(footNow)}
   else if(rod.shifts){
    for(let i=0;i<stemNow.length;i++)stemNow[i]=stemFrom[i]+share*(stemTo[i]-stemFrom[i])
    for(let c=0;c<3;c++)edgeNow[c]=edgeFrom[c]+share*(edgeTo[c]-edgeFrom[c])
    squareTo(edgeNow,stemNow,rod.stem)
   }
   rod.begin(t,rod.loose?truly:down,head,rod.loose?0:sway,drag,rod.shifts&&!swings?stemNow:null,rod.shifts&&!swings?edgeNow:null,rod.shifts&&swings?footNow:null)
   rod.due=rod.free||rod.neck?Infinity:0;rod.leaning=false
   this.feel(rod,t,share)
  }
  const {held}=this,busy=this.busy??=[]
  for(const grab of held.values()){
   const {from,to}=grab
   grab.all+=grab.slid;grab.slid=0
   grab.target=from&&share<1?from.map((x,c)=>x+share*(to[c]-x)):to
  }
  for(let round=0;round<choices.most;round++){
   this.meet()
   // After the usual rounds only a loc goes on that would still move far, such as a free end that whips over the head. Its moves get shorter and shorter then, so that it ends also where it finds no rest between two places that touch in turn.
   const more=round-choices.rounds,cap=more<0?Infinity:choices.leap*.5**(more/4)
   this.choose(busy,more<0?choices.close:choices.far)
   if(!busy.length)break
   for(const rod of busy){
    rod.gather(t,fade);rod.air=Infinity
    this.stand(rod)
    this.touch(rod)
    this.tie(rod)
    if(held.has(rod))this.grip(rod,held.get(rod))
    rod.work()
   }
   this.together(busy)
   for(const rod of busy){
    const way=max(rod.move(cap,round>=choices.calm),rod.neck&&held.has(rod)?this.slide(rod,held.get(rod)):0) // not a limit: what still moves, the loc or the place in the hand
    if(way>choices.close)this.again(rod)
    // How far would it move in the next round? A loc comes nearer to its goal with the square of its move, one that touches something, or has just moved far enough to do so, a little slower, see rod-rounds.
    const [own,square,beside]=choices.next,leans=rod.leaning||rod.air<way
    rod.due=rod.neck||held.has(rod)||leans&&round?way:(leans?beside:own)*way+square*way*way
   }
  }
  this.stick()
  for(const rod of rods){
   if(!rod.awake)continue
   if(!sound(rod.x)){this.mend(rod);continue}
   const v=rod.v.slice(),speed=rod.end(t,head)
   let change=0
   for(let i=0;i<v.length;i++)change=max(change,abs(v[i]-rod.v[i]))
   rod.speed=speed;rod.change=change
  }
 }
 /** Says which locs are solved in the next round: those that still move, and the ones that touch them.
  * @param {Rod[]} busy - receives them [none]
  * @param {number} least - way from which on a loc counts as moving [mm]
  * @returns {undefined} fills busy, sets busy of every loc
  * @equation still moving: a joint would move by `least` or more
  * @source this file
  * @limits rod-rounds, rod-calm
  */
 choose(busy,least=choices.close){
  const {rods,contacts,ties}=this
  busy.length=0
  for(const rod of rods){rod.busy=rod.awake&&(rod.free>0||!!rod.neck)&&rod.due>=least;if(rod.busy)busy.push(rod)}
  // One ring of neighbours around them. What lies behind the ring is done, and a wall for it, see `touch`.
  for(let k=0,moving=busy.length;k<moving;k++){
   const rod=busy[k]
   for(const c of rod.list){const {A,B}=contacts[c],other=A===rod?B:A;if(other.awake&&(other.free||other.neck)&&!other.busy){other.busy=true;busy.push(other)}}
   for(const {A,B} of ties){const other=A===rod?B:B===rod?A:null;if(other?.awake&&(other.free||other.neck)&&!other.busy){other.busy=true;busy.push(other)}}
  }
 }
 /** Solves the locs of this round that have grown together, every group as one.
  * @param {Rod[]} busy - the locs of this round, their equations are written [none]
  * @returns {object[]} what the locs of this round are for the forces between them, each once: a loc by itself, or a group of locs that have grown together [as in rods.js and married.js]
  * @equation see `Married`; a group = all locs of this round that hang together through ties
  * @source this file
  * @limits rod-links
  */
 wed(busy){
  for(const rod of busy){rod.group=rod.body=rod;rod.meets.length=0}
  const groups=new Map(),both=this.ties.filter(({A,B})=>A.busy&&A.awake&&B.busy&&B.awake)
  for(const {A,B} of both){const p=headOf(A),q=headOf(B);if(p!==q)q.group=p}
  for(const {A,B} of both)for(const rod of [A,B]){const g=headOf(rod);if(!groups.has(g))groups.set(g,new Set());groups.get(g).add(rod)}
  for(const members of groups.values()){
   // Always in the same order, so that the result does not depend on who moved first.
   const rods=this.rods.filter(rod=>members.has(rod)),name=rods.map(rod=>rod.swings?rod.id+'~':rod.id).join() // a stem that turns has unknowns of its own
   let one=this.married.get(name)
   if(!one)this.married.set(name,one=new Married(rods,both.filter(({A})=>members.has(A)),{wide,row}))
   one.meets.length=0;one.work()
   for(const rod of rods)rod.body=one
  }
  return [...new Set(busy.map(rod=>rod.body))]
 }
 /** Finds the forces between the locs of this round and gives them to the locs.
  * @param {Rod[]} busy - the locs of this round, their equations are solved without these forces, or written for those that have grown together [none]
  * @returns {undefined} changes the solutions of the locs
  * @equation see `balance` in coupling.js; a group = all locs that hang together through ties and through places that touch now or would touch without the forces
  * @source this file
  * @limits rod-touch, rod-links, couple-rounds, couple-straight
  */
 together(busy){
  const {contacts,used}=this,law={locs:choices.locs,mu:this.between,slip:choices.slip},bodies=this.wed(busy),places=[]
  for(let k=0;k<used;k++){
   const one=contacts[k],{A,B,i,j,s,u,at,way,free,stuck}=one
   if(!A.busy||!B.busy)continue
   const a=3*i,b=3*j
   for(let c=0;c<3;c++){
    at[c]=A.x[a-3+c]+s*(A.x[a+c]-A.x[a-3+c])-B.x[b-3+c]-u*(B.x[b+c]-B.x[b-3+c])
    way[c]=at[c]-A.o[a-3+c]-s*(A.o[a+c]-A.o[a-3+c])+B.o[b-3+c]+u*(B.o[b+c]-B.o[b-3+c])+stuck[c]
    free[c]=0
   }
   A.wayOf(one,free);B.wayOf(one,free)
   const dent=one.need-one.x*at[0]-one.y*at[1]-one.z*at[2]
   if(!(dent>0)&&!(dent-one.x*free[0]-one.y*free[1]-one.z*free[2]>0))continue
   places.push(one)
   // A loc that stays where it is has no body in this round and gives way to nothing.
   A.body?.meets.push(one);if(B.body!==A.body)B.body?.meets.push(one)
   const p=headOf(A),q=headOf(B)
   if(p!==q)q.group=p
  }
  if(!places.length)return
  const groups=new Map()
  for(const one of places){const g=headOf(one.A);if(!groups.has(g))groups.set(g,[]);const list=groups.get(g);one.c=list.length;list.push(one)}
  // Where nothing rubs, one number per place is enough.
  const along=!law.mu&&!busy.some(rod=>rod.neck)
  for(const [group,list] of groups){
   const parts=bodies.filter(body=>body.meets.length&&headOf(body.rods?.[0]??body)===group) // not a limit: a loc by itself has no others
   if(along)press(list,parts.map(body=>body.giveAlong(body.meets)),law)
   else balance(list,parts.map(body=>body.give(body.meets)),law)
  }
  for(const body of bodies){
   if(!body.meets.some(({force:[x,y,z]})=>x||y||z))continue
   for(const rod of body.rods??[body])rod.leaning=true
   body.lean(body.meets)
  }
 }
 /** Puts a loc back whose numbers have broken.
  * @param {Rod} rod - the loc [none]
  * @returns {undefined} the loc stands where it was at the start of the step, without speed
  * @equation none, bookkeeping
  * @source this file
  * @limits rod-mend
  */
 mend(rod){
  const {neck}=rod
  this.mended++
  rod.x.set(rod.safe);rod.v.fill(0);rod.pull.fill(0);rod.speed=0;rod.change=Infinity
  // Its way is unknown now, so nothing that was remembered about it counts any more.
  rod.path=0;rod.clear.fill(-Infinity);this.until.fill(-Infinity)
  if(neck){rod.shift.set(neck.shift);rod.turn.set(neck.turn);rod.stand();neck.end(rod.shift,rod.turn)}
  if(rod.swings){this.footAt(rod,rod.seat,rod.foot);rod.socket()}
  this.untwist(rod,neck?{origin:neck.origin,shift:rod.shift,matrix:rod.matrix}:rod.seat)
 }
 // ---- Contacts ----

 /** Reads the skin under one place of a loc: how far away it is and which way it faces.
  * @param {Rod} rod - the loc [none]
  * @param {number} p - the place, see `spotOf`; it stands in `spot` already [none]
  * @param {number} reach - how near the skin must be to count, on top of the radius of the loc [mm]
  * @param {number} used - what counts as used up of the distances that were read, see `feel` [mm]
  * @returns {boolean} is the skin near? [none]
  * @equation gap = distance of the surface of the loc from the skin; face = direction out of the skin. Clear of it: the distance that `gap` of the ground gives, plus what is used up already
  * @source `support` and `inReach` in sim-engine.js
  * @limits rod-touch, rod-again
  */
 faced(rod,p,reach,used){
  const {gap,face,from,places,clear}=rod,{ground,facade}=this,a=3*p,r=this.radiusOf(rod,p)
  let deep=0
  for(let c=0;c<3;c++)from[a+c]=load[c]=spot[c]
  if(facade?.lift(spot,lifted))for(let c=0;c<3;c++)load[c]-=lifted[c]
  clear[p]=(ground.gap?.(load)??0)+used // not a limit: a ground that cannot say how far away it is gets asked every time
  if(!(clear[p]-used>1.3*(r+reach))){for(let c=0;c<3;c++)load[c]=spot[c];deep=ground.touch(load,r+reach,places+p)}
  gap[p]=deep>0?reach-deep:Infinity
  if(!(deep>0))return false
  for(let c=0;c<3;c++)face[a+c]=(load[c]-spot[c])/deep
  return true
 }
 /** Looks where a loc is near the skin.
  * @param {Rod} rod - the loc at the start of a piece of time [none]
  * @param {number} t - length of the piece of time [s]
  * @param {number} share - part of the step that has passed at its end; the first call in a step also reads how the skin moves [share]
  * @returns {undefined} fills gap, face, from and glide
  * @equation see `faced`, at every joint and every middle of a piece. A place that was further away than its radius by x is not asked again before it and the skin have moved by x / 2.25 together: 1.5 for the slope of the distance field, 1.5 for skin that leans
  * @source this file
  * @limits rod-touch
  */
 feel(rod,t,share){
  const {x,gap,under,glide,clear}=rod,{facade}=this,reach=choices.near+rod.speed*t,first=share<=1/choices.parts+1e-9,used=2.25*(rod.path+(facade?.swept??0)) // not a limit: a head that does not give way
  for(let p=rod.low;p<=2*rod.n;p++){
   const a=3*p
   if(clear[p]-used>1.3*(this.radiusOf(rod,p)+reach))gap[p]=Infinity
   else{this.spotOf(rod,x,p,spot);this.faced(rod,p,reach,used)}
   if(!first)continue
   if(gap[p]===Infinity){if(under[a]===under[a]){under[a]=NaN;glide[a]=glide[a+1]=glide[a+2]=0}continue}
   // Skin that moves takes the loc along. How far has it moved here since the last step?
   if(!facade)continue
   facade.lift(spot,lifted)
   for(let c=0;c<3;c++){glide[a+c]=under[a]===under[a]?(lifted[c]-under[a+c])/choices.parts:0}
   for(let c=0;c<3;c++)under[a+c]=lifted[c]
  }
 }
 /** Looks at the skin again where a round has moved a loc far from the places at which it was read.
  * @param {Rod} rod - the loc after a round [none]
  * @returns {undefined} changes gap, face and from of these places
  * @equation see `faced`; a place counts as moved when it is further than `choices.again` from where it was read, along its plane when it has one: straight in or out the plane stays the same
  * @source this file
  * @limits rod-again
  */
 again(rod){
  const {x,gap,face,from,clear}=rod,used=2.25*(rod.path+(this.facade?.swept??0)) // not a limit: a head that does not give way
  for(let p=rod.low;p<=2*rod.n;p++){
   const a=3*p,near=gap[p]<Infinity
   if(!near&&clear[p]-used>1.3*(this.radiusOf(rod,p)+choices.near))continue
   this.spotOf(rod,x,p,spot)
   const u=spot[0]-from[a],v=spot[1]-from[a+1],w=spot[2]-from[a+2],out=near?u*face[a]+v*face[a+1]+w*face[a+2]:0
   if(u*u+v*v+w*w-out*out>choices.again**2)this.faced(rod,p,choices.near,used)
  }
 }
 /** Lets a loc rest on the skin.
  * @param {Rod} rod - the loc, its equations are written [none]
  * @returns {undefined} adds springs to its equations, and keeps how near the nearest thing is that it does not touch
  * @equation push from `push` along the normal of the skin, for the dent that goes beyond the one at rest; friction see `rub`
  * @source this file
  * @limits rod-touch, rod-slip
  */
 stand(rod){
  const {x,o,gap,face,from,sunk,glide,shares,stuck}=rod,mu=this.onSkin,old=[0,0,0]
  for(let p=rod.low;p<=2*rod.n;p++){
   if(gap[p]===Infinity)continue
   const a=3*p,nx=face[a],ny=face[a+1],nz=face[a+2]
   this.spotOf(rod,x,p,spot)
   const dent=-(gap[p]+nx*(spot[0]-from[a])+ny*(spot[1]-from[a+1])+nz*(spot[2]-from[a+2]))-sunk[p]
   if(!(dent>0)){rod.air=min(rod.air,-dent);continue}
   rod.leaning=true
   push(dent,choices.skin,force)
   this.spotOf(rod,o,p,old)
   for(let c=0;c<3;c++)load[c]=spot[c]-old[c]-glide[a+c]+stuck[a+c]
   rub(nx,ny,nz,force[0],force[1],mu,load)
   rod.spring(pieceOf(p),shares[p],K,load)
  }
 }
 /** Keeps how far every place that touches something has been dragged along it since it began to touch. Friction pulls it back by as much, so a loc at rest stays where it is instead of creeping on.
  * @returns {undefined} fills stuck of the rods, for the skin, and of this, for the places between locs, with the dent that both had there when they were last awake
  * @equation new = part along the surface of (old + way in this piece of time), cut to `choices.stick`; nothing where nothing touches
  * @source a link that stretches up to the limit of Coulomb friction (Cundall and Strack 1979, Geotechnique 29, 47-65, between grains)
  * @limits rod-slip
  */
 stick(){
  if(!this.onSkin&&!this.between)return
  const {rods,contacts,used}=this,count=rods.length,next=new Map(),most=choices.stick,old=[0,0,0],way=[0,0,0]
  /** Takes the part of `way` along a surface, and cuts it.
   * @param {number} x - direction out of the surface [none]
   * @param {number} y - same, second number [none]
   * @param {number} z - same, third number [none]
   * @returns {boolean} is it a number? [none]; changes way [mm]
   * @equation u = way - (way . n) n; u min(1, most / |u|)
   * @source geometry
   * @limits rod-slip
   */
  const along=(x,y,z)=>{
   const out=way[0]*x+way[1]*y+way[2]*z;way[0]-=out*x;way[1]-=out*y;way[2]-=out*z
   const far=sqrt(way[0]*way[0]+way[1]*way[1]+way[2]*way[2])
   if(far>most)for(let c=0;c<3;c++)way[c]*=most/far
   return Number.isFinite(far)
  }
  for(const rod of rods){
   if(!rod.awake)continue
   const {x,o,gap,face,from,sunk,glide,stuck}=rod
   for(let p=rod.low;p<=2*rod.n;p++){
    const a=3*p,near=gap[p]!==Infinity
    if(near)this.spotOf(rod,x,p,spot)
    if(!near||gap[p]+face[a]*(spot[0]-from[a])+face[a+1]*(spot[1]-from[a+1])+face[a+2]*(spot[2]-from[a+2])+sunk[p]>=0){stuck[a]=stuck[a+1]=stuck[a+2]=0;continue}
    this.spotOf(rod,o,p,old)
    for(let c=0;c<3;c++)way[c]=spot[c]-old[c]-glide[a+c]+stuck[a+c]
    const sound=along(face[a],face[a+1],face[a+2])
    for(let c=0;c<3;c++)stuck[a+c]=sound?way[c]:0
   }
  }
  for(let k=0;k<used;k++){
   const {A,B,a,b,i,j,s,u,x,y,z,need,stuck,lain}=contacts[k],p=3*i,q=3*j
   let far=0
   for(let c=0;c<3;c++){
    const one=A.x[p-3+c]+s*(A.x[p+c]-A.x[p-3+c]),two=B.x[q-3+c]+u*(B.x[q+c]-B.x[q-3+c])
    far+=(one-two)*(c?c>1?z:y:x)
    way[c]=(A.awake?one-A.o[p-3+c]-s*(A.o[p+c]-A.o[p-3+c]):0)-(B.awake?two-B.o[q-3+c]-u*(B.o[q+c]-B.o[q-3+c]):0)+stuck[c]
   }
   if(!(need>far)||!along(x,y,z))continue
   const key=a<b?a*count+b:b*count+a,side=a<b?1:-1,one={p:a<b?i+s:j+u,q:a<b?j+u:i+s,x:side*way[0],y:side*way[1],z:side*way[2],dent:A.awake&&B.awake?need-far:lain}
   if(next.has(key))next.get(key).push(one);else next.set(key,[one])
  }
  // Two that sleep stay as they are.
  for(const [key,list] of this.stuck)if(!next.has(key)&&!rods[floor(key/count)].awake&&!rods[key%count].awake)next.set(key,list)
  this.stuck=next
 }
 /** Looks up how far a place at which two locs touch has been dragged, see `stick`.
  * @param {object} one - the place, with a and b = numbers of its two locs [none]
  * @returns {undefined} fills its stuck, and lain: how deep both lay in each other there when they were last awake [mm]
  * @equation that of the nearest place of the same two locs which is at most half a piece away on both together: the place wanders along them when they slide
  * @source this file
  * @limits rod-slip
  */
 recall(one){
  const {a,b,i,j,s,u,stuck}=one,count=this.rods.length,list=this.stuck.get(a<b?a*count+b:b*count+a),p=a<b?i+s:j+u,q=a<b?j+u:i+s,side=a<b?1:-1
  stuck[0]=stuck[1]=stuck[2]=one.lain=0
  if(!list)return
  let best=.5
  for(const other of list){
   const away=abs(other.p-p)+abs(other.q-q)
   if(away<best){best=away;stuck[0]=side*other.x;stuck[1]=side*other.y;stuck[2]=side*other.z;one.lain=other.dent}
  }
 }
 /** Lets a loc rest on the neighbours that carry it in its resting pose.
  * @param {Rod} rod - the loc, its equations are written [none]
  * @returns {undefined} adds springs to its equations
  * @equation see `restPush`
  * @source bed.js
  * @limits bed-place
  */
 carry(rod){
  for(const one of rod.rests)if(restPush(one,rod.x,load,K)){rod.leaning=true;rod.spring(one.j,one.s,K,load)}
 }
 /** Places at which a loc lies on the skin in its resting pose.
  * @param {Rod} rod - the loc [none]
  * @param {number} near - how near the skin must be [mm]
  * @returns {object[]} {p: the place, see `spotOf`; j and s: its piece and the share along it [none]; n: direction out of the skin [none]; gap: distance of its surface from the skin [mm]}
  * @equation see `faced`, on the skin at rest
  * @source `support` in sim-engine.js
  * @limits none
  */
 skinUnder(rod,near){
  const out=[]
  for(let p=rod.low;p<=2*rod.n;p++){
   const r=this.radiusOf(rod,p),there=this.spotOf(rod,rod.rest,p,[0,0,0]),to=there.slice(),deep=this.ground.touch(to,r+near,rod.places+p)
   if(deep>0)out.push({p,j:pieceOf(p),s:rod.shares[p],n:to.map((v,c)=>(v-there[c])/deep),gap:near-deep})
  }
  return out
 }
 /** Places at which locs lie on each other in their resting pose.
  * @param {number} near - how near their surfaces must be [mm]
  * @returns {object[]} as in `contacts`: {A, i, s, B, j, u: both locs, pieces and shares along them [none]; x, y, z: direction from the second to the first [none]}
  * @equation see `meet`
  * @source `surfaces`
  * @limits none
  */
 touching(near){
  const {guard}=this
  for(const rod of this.rods){rod.awake=true;rod.due=Infinity}
  this.guard=near;this.paired=false;this.look(0);this.meet()
  for(const rod of this.rods)rod.awake=false
  this.guard=guard;this.paired=false
  return this.contacts.slice(0,this.used)
 }
 /** How far apart the middle lines of two places of different locs have to be.
  * @param {number} wide - both half widths together [mm]
  * @param {number} rest - how far apart the two places are in the resting pose [mm]
  * @returns {number} distance below which they push each other apart [mm]
  * @equation the smaller of the two: locs that overlap in the drawn pose do not push at rest
  * @source this file
  * @limits rod-rest
  */
 spaceFor(wide,rest){return min(wide,rest)}
 /** Finds where locs touch each other now, or could touch in this round.
  * @returns {undefined} fills contacts and the list of every rod, sets overlap: how deep the surfaces of two locs are in each other at most [mm]
  * @equation dent = distance at which both surfaces touch - distance of the middle lines; two places never have to be further apart than in the resting pose
  * @source `surfaces`
  * @limits rod-touch, rod-rest
  */
 meet(){
  const {rods,pairs,until,contacts,ways,moves,guard,corner}=this
  for(let a=0;a<rods.length;a++){const rod=rods[a];rod.list.length=0;ways[a]=rod.path;moves[a]=rod.awake?1:0}
  let used=0,deepest=0
  for(let q=0,k=0;k<this.many;q+=4,k++){
   const a=pairs[q],b=pairs[q+2],way=ways[a]+ways[b]
   if(way<until[k]||!(moves[a]|moves[b]))continue
   const A=rods[a],B=rods[b],i=pairs[q+1],j=pairs[q+3],far=surfaces(A,i,B,j,near),[s,u,dx,dy,dz,wideA,wideB]=near,apart=far-wideA-wideB
   if(apart>=guard){until[k]=way+apart-guard;continue}
   const reach=min(guard,2*((A.awake?A.due:0)+(B.awake?B.due:0)))
   deepest=max(deepest,-apart) // not a limit: 0 when no two locs overlap
   if(apart<corner){used=this.corners(A,i,B,j,used);used=this.corners(B,j,A,i,used)}
   if(apart>=reach||far<1e-6)continue
   if(elsewhere(A,i,B,j,far,near))continue
   const need=this.spaceFor(wideA+wideB,apartDrawn(A,i,s,B,j,u))
   if(far>=need+reach)continue
   const one=contacts[used]??={A:null,B:null,i:0,j:0,s:0,u:0,x:0,y:0,z:0,need:0,stiff:0,at:[0,0,0],way:[0,0,0],free:[0,0,0],force:[0,0,0],stuck:[0,0,0],lain:0,c:0} // not a limit: 0 for a contact, see `balance`
   one.A=A;one.B=B;one.i=i;one.j=j;one.s=s;one.u=u;one.x=dx/far;one.y=dy/far;one.z=dz/far;one.need=need;one.a=a;one.b=b
   this.recall(one)
   if(A.awake)A.list.push(used);else if(feels(A,need-far,one.lain))A.nudged=true
   if(B.awake)B.list.push(used);else if(feels(B,need-far,one.lain))B.nudged=true
   used++
  }
  this.used=used;this.overlap=deepest
 }
 /** Notes where the outer joint of a piece of one loc lies beside a piece of another one. Two pieces that lie side by side have one nearest place; with only that one to hold them they would turn about it into each other.
  * @param {Rod} A - the loc with the joint [none]
  * @param {number} i - number of the joint [none]
  * @param {Rod} B - the other loc [none]
  * @param {number} j - its piece [none]
  * @param {number} used - how many contacts there are [none]
  * @returns {number} how many there are with this one [none]
  * @equation u = (x(i) - y(j-1)) . (y(j) - y(j-1)) / |y(j) - y(j-1)|^2 from 0 to 1, so that every joint belongs to one piece; nearer than `corner`
  * @source geometry
  * @limits rod-surface
  */
 corners(A,i,B,j,used){
  const {x}=A,{x:y}=B,a=3*i,b=3*j,ex=y[b]-y[b-3],ey=y[b+1]-y[b-2],ez=y[b+2]-y[b-1],px=x[a]-y[b-3],py=x[a+1]-y[b-2],pz=x[a+2]-y[b-1],u=(px*ex+py*ey+pz*ez)/(ex*ex+ey*ey+ez*ez)
  if(!(u>=0&&u<1)||i===A.n&&A.cut||B.cut&&(j===1||j===B.n))return used
  const dx=px-u*ex,dy=py-u*ey,dz=pz-u*ez,far=sqrt(dx*dx+dy*dy+dz*dz),wide=A.r[i]+B.r[j-1]+u*(B.r[j]-B.r[j-1])
  if(far-wide>=this.corner||far<1e-6)return used
  const one=this.contacts[used]??={A:null,B:null,i:0,j:0,s:0,u:0,x:0,y:0,z:0,need:0,stiff:0,at:[0,0,0],way:[0,0,0],free:[0,0,0],force:[0,0,0],stuck:[0,0,0],lain:0,c:0} // not a limit: 0 for a contact, see `balance`
  one.stuck.fill(0);one.lain=0;one.A=A;one.B=B;one.i=i;one.j=j;one.s=1;one.u=u;one.x=dx/far;one.y=dy/far;one.z=dz/far;one.need=this.spaceFor(wide,apartDrawn(A,i,1,B,j,u))
  if(A.awake)A.list.push(used)
  if(B.awake)B.list.push(used)
  return used+1
 }
 /** Lets a loc lean on the locs that it touches and that are not solved together with it: those that sleep and those that cannot move. Those that carry it in its resting pose follow at the end, see `carry`.
  * @param {Rod} rod - the loc, its equations are written [none]
  * @returns {undefined} adds springs to its equations, and keeps how near the nearest thing is that it does not touch
  * @equation as `stand`, with the other loc where it is now
  * @source this file
  * @limits rod-touch, rod-slip
  */
 touch(rod){
  for(const k of rod.list){
   const {A,B,i,j,s,u,x,y,z,need,stuck}=this.contacts[k],a=3*i,b=3*j,side=rod===A?1:-1,other=side>0?B:A
   let far=0
   for(let c=0;c<3;c++){
    const p=A.x[a-3+c]+s*(A.x[a+c]-A.x[a-3+c]),q=B.x[b-3+c]+u*(B.x[b+c]-B.x[b-3+c]),v=A.awake?A.o[a-3+c]+s*(A.o[a+c]-A.o[a-3+c]):p,w=B.awake?B.o[b-3+c]+u*(B.o[b+c]-B.o[b-3+c]):q
    far+=(p-q)*(c?c>1?z:y:x);load[c]=side*(p-q-v+w+stuck[c])
   }
   const dent=need-far
   if(!(dent>0)){rod.air=min(rod.air,-dent);continue}
   if(other.busy)continue
   rod.leaning=true
   push(dent,choices.locs,force)
   rub(side*x,side*y,side*z,force[0],force[1],this.between,load)
   const piece=side>0?i:j
   if(piece>rod.stem||rod.neck||rod.swings)rod.spring(piece,side>0?s:u,K,load)
  }
  if(rod.rests)this.carry(rod)
 }
 /** Holds a loc to the locs that it has grown into. Those that are in this round as well are solved together with it, see `wed`; to the others it is tied like to something fixed.
  * @param {Rod} rod - the loc, its equations are written [none]
  * @returns {undefined} adds springs to its equations, or marks it as bound
  * @equation force = - stiffness x (distance of the two places - distance at rest)
  * @source `sharedRoots` in sim-engine.js
  * @limits rod-links
  */
 tie(rod){
  for(const {A,i,s,B,j,u,stiff,ref} of this.ties){
   if(A!==rod&&B!==rod)continue
   const side=A===rod?1:-1,piece=side>0?i:j,other=side>0?B:A
   rod.leaning=true
   if(other.busy&&other.awake){rod.bound=true;continue}
   if(piece<=rod.stem&&!rod.neck&&!rod.swings)continue
   for(let c=0,p=3*i,q=3*j;c<3;c++)load[c]=-side*stiff*(A.x[p-3+c]+s*(A.x[p+c]-A.x[p-3+c])-B.x[q-3+c]-u*(B.x[q+c]-B.x[q-3+c])-ref[c])
   K[0]=K[2]=K[5]=stiff;K[1]=K[3]=K[4]=0
   rod.spring(piece,side>0?s:u,K,load)
  }
 }
 /** The locs that carry a part without a root, because it has grown into them.
  * @param {string} id - name of the part [none]
  * @param {number} least - weakest pull that counts [N]
  * @returns {string[]} names of these locs and parts; empty when none of them carries it [none]
  * @equation a loc counts when the pulls of its ties with the part add up to `least`, each as in `tie`
  * @source this file
  * @limits rod-links
  */
 holders(id,least){
  const rod=this.byId.get(id),pulls=new Map()
  for(const {A,i,s,B,j,u,stiff,ref} of this.ties){
   if(A!==rod&&B!==rod)continue
   const other=(A===rod?B:A).id,p=3*i,q=3*j,far=hypot(...ref.map((rest,c)=>A.x[p-3+c]+s*(A.x[p+c]-A.x[p-3+c])-B.x[q-3+c]-u*(B.x[q+c]-B.x[q-3+c])-rest))
   pulls.set(other,(pulls.get(other)??0)+stiff*far) // not a limit: the sum begins at nothing
  }
  return [...pulls].filter(([,pull])=>pull>=least).map(([name])=>name)
 }
 // ---- The hand ----

 /** Where a hand can be that reaches for a place inside the head: on the skin.
  * @param {string} id - loc that it holds [none]
  * @param {number} index - joint in the hand, also between two joints [none]
  * @param {number[]} target - place that it reaches for [mm]
  * @returns {number[]} that place, moved out of the skin by the radius of the loc [mm]
  * @equation see `support` in sim-engine.js
  * @source the ground of the locs
  * @limits none
  */
 outside(id,index,target){
  const rod=this.byId.get(id),place=target.slice()
  this.ground.run(()=>this.ground.touch(place,rod.r[min(rod.n,ceil(index))],-1)) // not a limit: the hand cannot hold a point behind the tip
  return place
 }
 /** Place on a loc that a hand can hold.
  * @param {Rod} rod - the loc [none]
  * @param {number} rod.n - number of its last joint [none]
  * @param {number} rod.first - where the loc begins on its first piece [share]
  * @param {number} rod.last - where it ends on its last piece [share]
  * @param {number} index - joint in the hand, also between two joints [none]
  * @returns {number} the same, or the end of the loc when the hand would hold nothing there [none]
  * @equation from the first place to the last one that is there
  * @source this file
  * @limits rod-hand
  */
 heldAt({n,first,last},index){return max(first,min(n-1+last,index))} // not a limit: the hand cannot hold a place behind the tip or before a cut end
 /** Where the held place of a loc is now.
  * @param {Rod} rod - the loc [none]
  * @param {number} index - joint in the hand, also between two joints [none]
  * @returns {number[]} the place [mm]
  * @equation along the straight piece between two joints
  * @source geometry
  * @limits none
  */
 heldPlace(rod,index){
  const {x}=rod,at=this.heldAt(rod,index),j=max(1,ceil(at)),s=at-j+1,i=3*j // not a limit: the first joint lies on the first piece
  return [0,1,2].map(c=>x[i-3+c]+s*(x[i+c]-x[i-3+c]))
 }
 /** How a hand pulls at its loc in the pose that the loc has now.
  * @param {Rod} rod - the loc [none]
  * @param {object} grab - what the hand does
  * @param {number} grab.index - joint in the hand, also between two joints [none]
  * @param {number[]} grab.target - place of the hand [mm]
  * @param {(object|null)} grab.rope - hairs between loc and hand when the hand holds only them, see `springOf` in grip.js; null for fingers on the loc itself [mm, mm/N, N]
  * @param {number} grab.slid - what has slipped in this piece of time [mm]
  * @param {number} grab.all - what had slipped in this step before [mm]
  * @returns {object} {j, s, way, far, gap, stiff, most, pull, slope}: piece of the loc in the hand and share along it [none]; way from there to the hand and its length [mm]; gap = how far the held place lies behind the hand, beyond the length of the hairs [mm]; spring of the hand and its largest pull, see `springOf` [N/mm, N]; pull and how fast it grows with the gap, see `pullOf` [N, N/mm]
  * @equation gap = distance, or max(0, distance - length of the hairs - what has slipped): hairs that slip get longer, a loc that slips is held further out
  * @source grip.js
  * @limits rod-hand
  */
 handAt(rod,{index,target,rope=null,slid=0,all=0}){ // not a limit: fingers on the loc itself, and nothing has slipped yet
  const {x,long,stem}=rod,at=this.heldAt(rod,index),j=max(1,ceil(at)),s=at-j+1,i=3*j
  let free=0
  // A part without a root hangs in the hand: nothing but the fingers gives way.
  if(!rod.loose)for(let k=stem+1;k<=j;k++)free+=long[k]*(k===j?s:1)
  const {long:hair,stiff,most}=springOf(free,this.scalp,rope),way=[0,1,2].map(c=>target[c]-x[i-3+c]-s*(x[i+c]-x[i-3+c])),far=sqrt(way[0]**2+way[1]**2+way[2]**2)
  const gap=rope?max(0,far-hair-all-slid):far,[pull,slope]=pullOf(gap,stiff,most,[0,0])
  return {j,s,way,far,gap,stiff,most,pull,slope}
 }
 /** Closes the hand on a loc.
  * @param {Rod} rod - the loc, its equations are written [none]
  * @param {object} grab - what the hand does [as in `handAt`]
  * @param {boolean} exact - true for the stiffness at this very pull, false for one with which a round never goes too far [none]
  * @returns {undefined} adds the spring of the hand to its equations
  * @equation force = pull x direction to the hand; stiffness along it = pull / gap, or its slope when `exact`; across it = pull / distance. The pull stops growing at the limit: with its slope of 0 a round would throw the loc far beyond the balance
  * @source grip.js; secant instead of tangent for a law that bends down (established)
  * @limits rod-hand
  */
 grip(rod,grab,exact=false){
  const {j,s,way,far,gap,stiff,pull,slope}=this.handAt(rod,grab)
  // The stem of a loc that neither leads its neck nor turns on its root hairs stands still.
  if(!rod.neck&&!rod.swings&&(j<=rod.stem||j===rod.stem+1&&!s)||grab.rope&&!gap)return
  const along=gap?exact?slope:pull/gap:stiff,side=far?pull/far:stiff,k=along-side,[p,q,r]=way.map(w=>far?w/far:0)
  K[0]=side+k*p*p;K[1]=k*p*q;K[2]=side+k*q*q;K[3]=k*p*r;K[4]=k*q*r;K[5]=side+k*r*r
  for(let c=0;c<3;c++)load[c]=side*way[c]
  rod.spring(j,s,K,load)
 }
 /** Lets a loc slip through the fingers, or the held hairs out of the loc, as far as the pull is too strong for the hand.
  * @param {Rod} rod - the loc after a round; it leads its neck [none]
  * @param {object} grab - what the hand does, as in `handAt`; changed in place
  * @param {boolean} grab.slips - false keeps the fingers closed [none]
  * @returns {number} how far it has slipped in this round, there or back [mm]
  * @equation way = gap - `slipAt`, times (pull in the loc before the fingers - pull behind them) / pull of the hand: what the fingers hold by friction. A loc that is as tight behind the hand as before it does not slip, one that is folded in the hand does. Right above the stem the share is the part of the pull that points along the loc. Within one piece of time a loc that has slipped too far comes back, never further than it was at its start
  * @source grip.js
  * @limits rod-hand, scalp-hurry
  */
 slide(rod,grab){
  if(!grab.slips)return 0
  const {j,far,gap,way,stiff,most,pull}=this.handAt(rod,grab),over=gap-slipAt(stiff,most),old=grab.slid
  if(!(old>0)&&over<=0)return 0
  if(grab.rope)grab.slid=max(0,old+over)
  else{
   const {x,n,long,pull:tight,stem}=rod,i=3*j
   // What the fingers hold by friction: the pull in the loc before them, less the pull behind them. Right above the stem nobody knows the pull before them, there it is the part of the hand's pull that points along the loc.
   const along=j-1>stem?(tight[j-1]-(j<n?tight[j+1]:0))/pull:(way[0]*(x[i]-x[i-3])+way[1]*(x[i+1]-x[i-2])+way[2]*(x[i+2]-x[i-1]))/(far*long[j])
   // Behind the tip there is nothing that could slip any further.
   const index=min(n-1+rod.last,grab.index+(max(0,old+over*min(1,max(0,along)))-old)/long[j])
   grab.slid=old+(index-grab.index)*long[j];grab.index=index
  }
  return abs(grab.slid-old)
 }
 /** What the scalp has to know about a hand on a loc that leads its neck, after a step.
  * @param {Rod} rod - the loc [none]
  * @param {object} grab - what the hand does [as in `handAt`]
  * @returns {object} {index, target, rope, gap}: where and how the hand held at the end of the step, see `handAt` [none, mm]; force: of the hand on the loc [N]; tension: pull in the loc right before the hand [N]; load: what the loc puts on its neck, see `move` of a rod [N, N mm]; slipMm: what has slipped in the step [mm]
  * @equation force = pull x direction; a hand on the stem pulls at the neck itself
  * @source this file
  * @limits none
  */
 pullOn(rod,grab){
  const {j,way,far,gap,pull}=this.handAt(rod,grab),{index,target,rope=null,slid,all}=grab // not a limit: fingers on the loc itself
  return {index,target:target.slice(),rope:rope&&{...rope,length:rope.length+all+slid},gap,force:way.map(w=>far?w/far*pull:0),tension:j-1>rod.stem?rod.pull[j-1]:pull,load:rod.gives.slice(),slipMm:all+slid} // not a limit: a hand right at the held place pulls in no direction
 }
 /** How hard a hand pulls at a part without a root.
  * @param {string} id - name of the part [none]
  * @returns {(object|null)} result of `pullOn` for the end of the last step; null when no hand holds it [as there]
  * @equation none, see `pullOn`
  * @source this file
  * @limits rod-loose
  */
 handOn(id){
  const rod=this.byId.get(id),grab=this.held.get(rod)
  return rod?.loose&&grab?this.pullOn(rod,grab):null
 }
 /** How a held loc answers when its neck moves, with the hand in it.
  * @param {string} id - name of the loc [none]
  * @param {number} t - time in which the neck moves; the loc is as heavy and as tough as it is within that time [s]
  * @returns {(Float64Array|null)} 6 x 6 stiffness, by rows: a movement (shift, turn) of the neck changes what the loc puts on it by -stiffness times that movement [N/mm, N, N mm]; null for a loc that no hand holds, that does not lead its neck, or that has not moved since the case was opened or saved
  * @equation all joints of the loc taken out of its equations, see `reduce`; the equations leave out that the arm of a pull turns along with the neck, which adds (f . a) 1 - (f a^T + a f^T) / 2 for a pull f at arm a. Counted are the pull of the first free piece, and what a hand pulls at the stem itself
  * @source elimination of one block (Schur complement); second derivative of the energy of a pull at an arm, as in `pointPull` of grip.js
  * @limits rod-answer
  */
 answer(id,t){
  const rod=this.byId.get(id),grab=this.held.get(rod)
  if(!this.ran||!rod?.neck||!grab)return null
  rod.gather(t,choices.fade*this.settings.damping,true)
  this.stand(rod);this.touch(rod);this.tie(rod)
  this.grip(rod,grab,true)
  factor(rod.band,wide*rod.free);rod.reduce()
  const {x,stem,pull,middle:m}=rod,out=rod.core.slice(),{j,s,way,far,pull:hand}=this.handAt(rod,grab),i=3*stem,d=3*j,first=[0,1,2].map(c=>x[i+3+c]-x[i+c]),size=sqrt(first[0]**2+first[1]**2+first[2]**2)
  const pulls=[[first.map(w=>w/size*pull[stem+1]),[0,1,2].map(c=>x[i+c]-m[c])]]
  if(j<=stem&&far)pulls.push([way.map(w=>w/far*hand),[0,1,2].map(c=>x[d-3+c]+s*(x[d+c]-x[d-3+c])-m[c])])
  // A hand on the first free piece pulls with a share of its force at the last joint of the stem.
  if(j===stem+1&&far)pulls.push([way.map(w=>w/far*hand*(1-s)),pulls[0][1]])
  for(const [f,a] of pulls){
   const along=f[0]*a[0]+f[1]*a[1]+f[2]*a[2]
   for(let r=0;r<3;r++)for(let c=0;c<3;c++)out[6*(3+r)+3+c]+=(r===c?along:0)-(f[r]*a[c]+a[r]*f[c])/2 // not a limit: ones on the diagonal
  }
  return out
 }

 // ---- Rest ----

 /** Wakes a loc in the middle of a step, while its root stays where it is.
  * @param {Rod} rod - the loc [none]
  * @returns {undefined} changes awake
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 wake(rod){
  rod.awake=true;rod.settled=false
  if(rod.loose){rod.shifts=false;rod.take(this.freed(rod))}else this.follow(rod,rod.seat)
 }
 /** The free end of a part without a root, made from its pose when it has none at the moment.
  * @param {Rod} rod - the part [none]
  * @returns {LooseEnd} its first piece as a body that goes and turns freely, see neck.js
  * @equation see `Rod.release`
  * @source this file
  * @limits rod-loose
  */
 freed(rod){return rod.tail??=rod.release()}
 /** Takes a part without a root out of the case: it has fallen out of sight.
  * @param {string} id - its name [none]
  * @returns {undefined} changes the lists of locs and ties; what may touch is looked at anew in the next step
  * @equation none, bookkeeping
  * @source this file
  * @limits rod-loose
  */
 dismiss(id){
  const rod=this.byId.get(id)
  this.byId.delete(id);this.held.delete(rod)
  this.rods=this.rods.filter(one=>one!==rod);this.strands=this.strands.filter(h=>h!==rod.strand)
  this.ties=this.ties.filter(({A,B})=>A!==rod&&B!==rod);for(const [name,{rods}] of this.married)if(rods.includes(rod))this.married.delete(name)
  this.balls=this.ballSpace=this.beside=undefined;this.paired=false;this.many=this.used=0;this.close.length=0
 }
 /** Lets locs fall asleep that have come to rest, and wakes sleeping ones that were pushed.
  * @returns {undefined} changes awake and settled
  * @equation asleep when no joint moves faster than `sleep.speed` and no speed changes by more than that; within `sleep.way` of its place it goes exactly there. Elsewhere its speed may change by no more than a tenth of that, and something must keep it from its place: a loc that it leans on, the skin, a root that has turned, or another weight than that of the resting pose
  * @source this file
  * @limits rod-sleep
  */
 doze(){
  const {way,speed,turn}=choices.sleep,{leans}=this
  for(const rod of this.rods){
   if(rod.nudged){rod.nudged=false;if(!rod.awake){rod.awake=true;rod.settled=false;continue}}
   if(!rod.awake||this.held.has(rod)||rod.speed>speed||rod.change>speed)continue
   const {x,rest,n,seat}=rod
   let far=0
   for(let j=0;j<=n;j++){carried(seat,rest,3*j,spot);for(let c=0;c<3;c++)far=max(far,abs(x[3*j+c]-spot[c]))}
   rod.settled=!rod.loose&&far<way&&turnOf(seat)<turn
   if(!rod.settled&&(rod.change>speed/10||far>=way&&!leans&&!rod.leaning&&turnOf(seat)*rod.reach<way))continue
   this.stop(rod)
   rod.written=true // its last small move has to reach the line of the loc too, also right after a checkpoint
  }
 }
 /** Lets a loc fall asleep where it is, or, when it is settled, exactly in its place.
  * @param {Rod} rod - the loc [none]
  * @returns {undefined} changes awake, x and v
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 stop(rod){
  rod.awake=false;rod.speed=0;rod.change=0;rod.v.fill(0);rod.pull.fill(0)
  rod.neck?.sleep(rod.settled);rod.neck=rod.tail=null;rod.spin=0
  this.lie(rod)
  // In its place it lies without any friction.
  if(rod.settled){rod.stuck.fill(0);this.lay(rod)}
 }
 /** Where a loc of a case that stands still belongs: where it sleeps, or its place while a hand has it or it still swings.
  * @param {string} id - name of the loc [none]
  * @returns {number[][]} points [mm]
  * @equation see `carried`; a loc slower than `sleep.stay` stays where it is
  * @source this file
  * @limits rod-place
  */
 placeOf(id){
  const {strand,awake,speed,seat,rest,n,loose}=this.byId.get(id)
  return !loose&&awake&&!this.leans&&!(speed<choices.sleep.stay&&!this.held.has(this.byId.get(id)))?Array.from({length:n+1},(_,j)=>carried(seat,rest,3*j,[0,0,0])):strand.line.map(p=>p.slice())
 }
 /** Puts every loc at once where it belongs, without speed. For a case that stands still, when its clock is stopped before all has come to rest. A part without a root has no such place: simulation.js takes it away when it is in the air.
  * @returns {undefined} changes the rods and the guides
  * @equation a loc in motion goes to its place as its root carries it now; one that sleeps elsewhere, that is slower than `sleep.stay` or that has another balance than the resting pose goes along with its root
  * @source `carried`
  * @limits rod-place
  */
 homeward(){
  const {leans,facade}=this
  for(const rod of this.rods){
   if(rod.loose)continue
   const at=facade?.rootOf(rod.id)??still,stays=rod.awake&&rod.speed<choices.sleep.stay&&!this.held.has(rod),home=rod.settled||rod.awake&&!leans&&!stays,{seat}=rod // not a limit: a root that has not moved
   if(!rod.awake&&at.shift.every((x,c)=>x===seat.shift[c])&&Array.from(at.matrix).every((x,k)=>x===seat.matrix[k]))continue
   rod.settled=false
   if(home)rod.lay=rod.laid=null;else this.lie(rod)
   rod.seat=seatOf(at)
   this.lay(rod)
   rod.settled=home&&turnOf(at)<choices.sleep.turn
   // Its weight counts from now on, not the swing in which it was stopped.
   if(home){rod.neck?.sleep(true);rod.neck=null}
   this.stop(rod);this.write(rod)
   delete rod.strand.velocity
   if(home)delete rod.strand.roll
  }
 }
 /** Lets hands draw locs to places within half a second and hold them until all is still. Then every loc stays where it is, as if clips held it.
  * @param {object[]} hands - {id, index, target}: loc, joint and place of each hand [none, none, mm]
  * @param {number} seconds - longest time that this may take [s]
  * @returns {undefined} moves the guides
  * @equation steps of 1/90 s until every loc is slower than `sleep.speed`
  * @source this file
  * @limits rod-place
  */
 clip(hands,seconds=6){
  const {position,turn}=this,{speed}=choices.sleep,from=hands.map(({id,index})=>this.byId.get(id).strand.line[index].slice())
  for(let k=1;k<=seconds*90;k++){
   const share=min(1,k/45)
   this.step(1/90,position,turn,hands.map((hand,i)=>({...hand,target:from[i].map((x,c)=>x+share*(hand.target[c]-x))})))
   if(k>45&&this.rods.every(rod=>!rod.awake||rod.speed<speed&&rod.change<speed))break
  }
  this.park()
 }
 /** Stops every loc where it is, as if a clip held it there. It stays until a hand, another loc or its root moves it, or until the case runs.
  * @returns {undefined} changes the rods and the guides
  * @equation none, bookkeeping
  * @source this file
  * @limits rod-place
  */
 park(){for(const rod of this.rods)if(rod.awake){this.stop(rod);this.write(rod)}}
 /** Writes the pose of a rod into its guide.
  * @param {Rod} rod - the loc
  * @param {object} rod.strand - its guide
  * @param {number[][]} rod.strand.line - points of the guide [mm]
  * @param {Float64Array} rod.x - pose of the rod, 3 per joint [mm]
  * @param {number} rod.n - number of its last joint [none]
  * @returns {undefined} moves the points of the guide
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 write({strand:{line},x,n}){for(let j=0;j<=n;j++){const p=line[j];p[0]=x[3*j];p[1]=x[3*j+1];p[2]=x[3*j+2]}}
}

/** Does a sleeping loc feel that one beside it has moved?
 * @param {Rod} rod - the loc that sleeps [none]
 * @param {number} dent - how deep the other one lies in it now; less than 0 for a gap [mm]
 * @param {number} lain - how deep it lay in it when both were last awake, 0 when they did not touch [mm]
 * @returns {boolean} then it has to wake [none]
 * @equation dent > lain + `sleep.touch`; for a loc that sleeps beside its place also dent < lain - `sleep.touch` where they touched, because the other one may have carried it
 * @source this file
 * @limits rod-sleep
 */
function feels(rod,dent,lain){const {touch}=choices.sleep;return dent>lain+touch||!rod.settled&&lain>touch&&dent<lain-touch}

/** Force and stiffness of a surface that a loc presses on and slides along.
 * @param {number} x - direction in which the surface pushes the loc [none]
 * @param {number} y - same, second number [none]
 * @param {number} z - same, third number [none]
 * @param {number} press - push of the surface [N]
 * @param {number} slope - how much more it pushes per dent [N/mm]
 * @param {number} mu - friction [ratio]
 * @param {number[]} way - how far the loc has moved against the surface in this piece of time; becomes the force on it [mm, N]
 * @returns {undefined} fills K and way
 * @equation friction = mu press u / (|u| + slip), u = the part of the way along the surface
 * @source Coulomb friction, smoothed so that a loc at rest does not tremble
 * @limits rod-slip
 */
function rub(x,y,z,press,slope,mu,way){
 const along=way[0]*x+way[1]*y+way[2]*z,u=way[0]-along*x,v=way[1]-along*y,w=way[2]-along*z,f=mu*press/(sqrt(u*u+v*v+w*w)+choices.slip),k=slope-f
 K[0]=f+k*x*x;K[1]=k*x*y;K[2]=f+k*y*y;K[3]=k*x*z;K[4]=k*y*z;K[5]=f+k*z*z
 way[0]=press*x-f*u;way[1]=press*y-f*v;way[2]=press*z-f*w
}

/** Gives the way out of the skin length 1, and makes the direction across it square to it.
 * @param {Float64Array} foot - what a stem stands on, see `foot` in `Rod`; changed in place [mm, none]
 * @returns {undefined} changes foot
 * @equation d / |d|; e - (e.d) d, then divided by its length
 * @source geometry (Gram and Schmidt)
 * @limits none
 */
function squareUp(foot){
 const d=hypot(foot[3],foot[4],foot[5])
 for(let c=3;c<6;c++)foot[c]/=d
 const lean=foot[6]*foot[3]+foot[7]*foot[4]+foot[8]*foot[5]
 for(let c=0;c<3;c++)foot[6+c]-=lean*foot[3+c]
 const e=hypot(foot[6],foot[7],foot[8])
 for(let c=6;c<9;c++)foot[c]/=e
}
/** Makes a direction square to the last piece of a stem and gives it length 1.
 * @param {number[]} edge - the direction, changed in place [none]
 * @param {Float64Array} x - joints of the stem, 3 per joint [mm]
 * @param {number} stem - number of its last joint [none]
 * @returns {undefined} changes edge
 * @equation e - (e.t) t, then divided by its length
 * @source geometry (Gram and Schmidt)
 * @limits none
 */
function squareTo(edge,x,stem){
 const a=3*stem,dx=x[a]-x[a-3],dy=x[a+1]-x[a-2],dz=x[a+2]-x[a-1],lean=(edge[0]*dx+edge[1]*dy+edge[2]*dz)/(dx*dx+dy*dy+dz*dz)
 edge[0]-=lean*dx;edge[1]-=lean*dy;edge[2]-=lean*dz
 const size=sqrt(edge[0]**2+edge[1]**2+edge[2]**2)
 for(let c=0;c<3;c++)edge[c]/=size
}
