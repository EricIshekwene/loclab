// What years do to a loc: its outer hairs rub their scales off and break, sun takes strength, combing breaks a few hairs, lint
// sticks, and a strong pull can tear it where it is weak. The laws are steps 9 and 10 of days.c. Here are their numbers.
//
// Hardly anything of this was ever measured on a loc. What is measured was measured on combed hair, and the way from there to a loc
// is a calculation with assumptions. Each number says so, with the range that is possible.
import {coil} from './fibre.js'
import {slide} from './roots.js'

/** Scale layers of a hair at the root, layers below which a hair frays and breaks, and layers that one stroke takes from a hair that lies outside. A stroke is counted in movements over a cotton pillow.
 * @source layers 08-A01 (measured: 7); bare hair is hardly ever seen, so it breaks below about 1.5 (08-A06, a hypothesis of the authors; the flat sides of tightly coiled hair have as many scales, its sharp edges only 1.5, 08-A11, A12).
 * @equation per stroke = .0063 layers a day at the tips of combed hair (08-A05) / 50 comb strokes a day (assumption) x .24. One pillow movement is taken for .24 of a comb stroke: friction work per mm of hair 4.7 kPa x .1 mm x .3 x 13 mm = 1.8 mN mm, of which 7 % of the
 *  hairs of the skin take part at a time, against .5 mN mm of a comb tooth. Possible range .05 to 1 comb strokes, so 1e-5 to 1.3e-4 */
export const scales={start:7,bare:1.5,perStroke:3e-5,low:1e-5,high:1.3e-4}
/** Share of the hairs of a loc of 700 hairs that lie in its outer skin, and wear of the hairs inside against those. @source 08-J12 (.13 to .32) and 08-J13 (0 to .3), both assumptions of the report */
export const outside={share:.22,inside:.1}
/** What takes the scales off besides a cotton pillow: the friction work of a stroke, and grip squared for how rough the thing is. For a loc that swings it is what 1 kPa for each g would do; days.c knows its weight. @source the square is an assumption */
export const wearOf=s=>s.rubs*(s.g??s.kPa)/4.5*s.reach/13*(s.grip/1.7)**2
/** Sun: strength left in hair that lies outside = e^(-perDose x dose), dose in 10,000 langleys (418 MJ/m2). `perHour` = langleys of an hour outdoors, mean over the year and the day; `lit` = share of the outer hairs on which it falls.
 * @source 08-C13 (fitted to four groups of hair that lay in the sun for ten weeks); perHour from the same paper: 35,200 langleys in ten weeks of summer and 10,200 in winter, 324 a day, twelve hours; lit is an assumption (a round loc under others shows the sky about a third) */
export const sun={perDose:.103,perHour:27,lit:1/3}
/** Lint: specks for each cm of loc and stroke over cotton, and share of them that a wash takes out. @source assumption: about two specks a year on each cm of a loc that lies on cotton; nobody counted it (08-G01) */
export const lint={perStroke:7e-5,washedOut:.05}
/** Combing: catches for each 50 mm of loose hair, and how hard they are (share of the strength of an average hair, spread like e^(-pull / at)).
 * @equation 5 x e^(-1 / at) = .0083 breaks for each hair and combing. That is .25 breaks a month (08-B06, calculated from the lengths at which combed hair of African descent settles) with one combing a day. Five catches are an assumption: it decides how much faster weakened hair breaks (a hair with .64 of its strength, as after strong bleach, ten times). `strokes` = strokes of a brush that go over every hair once (assumption) */
export const combing={catches:5,at:.156,strokes:10}
/** Strongest pull of a day on one loc [N], spread like e^(-pull / mean), and share of the strength of its hairs that it bears, because they are not all taut at once. @source both assumptions. A day with more than 10 N then comes once in 60 years for one loc, and twice a year on a head of 134. `touches` = hands in the hair an hour for which that holds; somebody who touches it twice as often pulls twice as often (assumption), and a loc that nothing ever touches is never pulled at */
export const pulls={mean:1,together:.6,touches:12.7}
/** What sun takes from the outer hairs in one day, as the exponent of e. @param {number} hours - outdoors */
export const sunOf=hours=>sun.perDose*sun.perHour*hours*sun.lit/10000
/** Scale layers that are left, outside and inside, for a piece that has lost so many. */
export const layersLeft=lost=>Math.max(0,scales.start-lost)
/** The loc hangs on the wet coils of its new growth. `hangs` = share of its weight that they carry, the rest lies on the head and the shoulders (assumption, .3 to 1); `wet` = weight of a wet loc against a dry one.
 * @source wet 08-F04 and 05-W03 (2.5 to 6, two claims about one head); density of hair 1.3 mg/mm3 */
export const weight={hangs:.7,wet:2.5,newton:1.3e-6*9.81}
/** Bending and twisting stiffness of wet hair against dry hair, and twisting against bending stiffness of a dry hair of this flat shape. @source 04-FIB rows as used in strands/studies/hold.mjs (E x .45, G x .246); G J / E I = .74 from E = 4,000 and G = 1,000 MPa */
const soft={bend:.45,twist:.246},twistAgainstBend=.74
/** Pull on one coil at which it stands half of the way between its own height and straight [N], for wet hair.
 * @equation A helix whose ends may turn. For a height s of 1 mm of its hair and c = sqrt(1 - s^2), its curvature is c^2 q and its twist s c q; q makes E = EI/2 (c^2 q - k)^2 + GJ/2 (s c q - t)^2 least, with k and t of the free coil. The pull is dE/ds.
 * @param {{turnMm:number,coilRise:number}} v @param {number} bend - bending stiffness of the dry hair [N mm2] */
export function opensHalf(v,bend){
 const {curvature:k,twist:t}=coil(v),B=bend*soft.bend,D=bend*twistAgainstBend*soft.twist,least=s=>{const c2=1-s*s,c=Math.sqrt(c2),q=(B*c2*k+D*s*c*t)/(B*c2*c2+D*s*s*c2);return .5*B*(c2*q-k)**2+.5*D*(s*c*q-t)**2},s=(1+v.coilRise)/2,e=1e-4
 return (least(s+e)-least(s-e))/(2*e)
}
/** What 1 mm3 of hair on one hair of the new growth does to its coils when it is wet, as a share of the load that opens them half of the way. @param {object} values @param {number} area - cross section of an average hair [mm2] @param {number} stiff - bending stiffness against that of the studied hair, as in loc.js */
export const loadOf=(values,area,stiff)=>weight.newton*weight.hangs*weight.wet/opensHalf(values,slide.bend*stiff)
