// One hair between its pore and the loc. When it is pulled, five things give,
// one behind the other, under the same pull:
//  1. its curls open               (soft, then suddenly stiff when it is straight)
//  2. the hair itself stretches    (very stiff until it starts to flow)
//  3. it slides in its follicle    (soft at first, stiffer the further it moves)
//  4. it lifts a small tent of skin (the part a 1.4 mm skin mesh cannot show)
//  5. it is drawn out of the loc   (where the hold in the loc is known, see hold.js)
// The hair pulls and never pushes on the skin sheet. It ends when the pull reaches
// the weaker of two numbers: the force that snaps it, or the hold of its root. Where
// the loc holds it less than that, it slides out of the loc instead.
// Forces are in newtons, lengths in millimetres. Nothing here is a statement
// about what is good or bad for a person.
import {uniform} from '../cycles.js'
import {constantsOf,evidence,normalQuantile} from './evidence.js'

const {PI,exp,log,pow,expm1,round,sqrt}=Math
const fixed=constantsOf()

/** Newtons in one gram of force, the unit most hair studies print.
 * @returns {number} force of one gram [N per gf]
 * @equation 1 gf = 0.001 kg x 9.81 m/s2
 * @source definition
 * @limits none
 */
export const gramForce=.00981

/** How soft damp air makes a hair, on a scale from room-dry (0) to soaked (1).
 * @returns {Array} pairs of relative humidity and wetness [%, share]
 * @equation wetness = (E(60 %) - E(humidity)) / (E(60 %) - E(100 %)), E = 3.8, 3.25, 2.9, 2.1, 1.65 GPa
 * @source 06-057, stretch stiffness of textured hair, read from a figure by the research file
 * @limits strand-wetness: straight lines between five readings
 */
export const humidityCurve=[[60,0],[71,.256],[82,.419],[96,.791],[100,1]]

/** Force that snaps a sound hair in water, as a share of the dry force.
 * @returns {number} wet over dry [ratio]
 * @equation 122 MPa / 155 MPa
 * @source 06-015, tightly curled African hair, 100 hairs per group
 * @limits strand-wet-snap: a second lab (06-003) found almost no loss
 */
export const wetSnapShare=.79

/** Scatter of the breaking stress between hairs of the same thickness.
 * @returns {number} standard deviation over mean [ratio]
 * @equation 28 MPa / 155 MPa
 * @source 06-015, tightly curled African hair
 * @limits strand-snap-spread
 */
export const snapStressSpread=.18

/** Length of hair for which the share of weak hairs was measured.
 * @returns {number} length between the clamps [mm]
 * @equation none, test set-up
 * @source 06-004, 06-005
 * @limits the paper on type 4 hair (06-011) gives no length
 */
export const testLength=50

/** Numbers of a root that the hair law reads. Whoever hands a root on hands on these.
 * @returns {string[]} names of arrays in the root records, or of numbers of one root: size of the hair [um], factor on the hold [ratio], phase, place of the first weak spot as a draw, length of the root [mm]
 * @equation none, bookkeeping
 * @source follicle.js
 * @limits none
 */
export const rootKeys=['wide','thin','holdFactor','phase','weak','rootLength']

/** Phase of a hair that is ready to fall. The others are 0 growing, 1 shrinking and 2 resting.
 * @returns {number} number of the phase [none]
 * @equation none, a name
 * @source follicle.js, `settlePhase`
 * @limits none
 */
export const readyPhase=3

// Below this pull the tent law is made straight, so that it has a finite slope at zero.
const tentStart=1e-5
/** Smallest and largest force unit of the look-up tables.
 * @returns {number[]} two forces [N]
 * @equation the tables have even steps in ln(1 + F/unit); unit = force scale of the hair's own coil, kept between these two
 * @source this file: the curve bends most sharply near that force
 * @limits strand-table
 */
const unitRange=[1e-6,1e-4]
const tableSteps=40

/** Wetness of a hair in damp air.
 * @param {number} humidity - relative humidity of the air [%]
 * @returns {number} 0 for room-dry hair, 1 for soaked hair [share]
 * @equation straight lines between the points of `humidityCurve`
 * @source 06-057, read from a figure
 * @limits strand-wetness: 0 below 60 % and 1 at 100 %
 */
export function wetnessAt(humidity){
 if(humidity<=humidityCurve[0][0])return 0
 for(let k=1;k<humidityCurve.length;k++){
  const [from,low]=humidityCurve[k-1],[to,high]=humidityCurve[k]
  if(humidity<=to)return low+(high-low)*(humidity-from)/(to-from)
 }
 return 1
}

// Weak places vanish along a straight line in water content. The line runs through
// the dry share and through 2 % per 50 mm at 80 % humidity (06-011).
const weakVanish=wetnessAt(80)/(1-log(1-fixed.weakShareDamp)/log(1-evidence.weakShare.value))

/** What the hair material is like at the wetness of the settings.
 * @param {object} settings - scalp settings: hairModulus, weakShare, wetness [GPa, share, share]
 * @returns {object} {modulus, yieldStress, yieldStretch, slope, tailSlope, tailFrom, tailStress, weakPerMm, snapShare} [MPa, MPa, ratio, MPa, MPa, ratio, MPa, 1/mm, ratio]
 * @equation E = E_dry (1 - 0.556 w); yield = 115 (1 - 0.55 w); weak places per mm = -ln(1 - share)/50 x max(0, 1 - w/0.42); w = wetness
 * @source 06-001, 06-003 (stiffness), 06-010, 06-020 (yield), 06-004, 06-011 (weak share), 06-015 (wet snap)
 * @limits strand-wetness, strand-weak-rule, strand-wet-snap; the slopes after yield are taken as equal wet and dry
 */
export function fibreState(settings){
 const wet=settings.wetness,modulus=1000*settings.hairModulus*(1-(1-fixed.wetModulus/evidence.hairModulus.value)*wet)
 const yieldStress=fixed.yieldStress*(1-(1-fixed.wetYieldShare)*wet),yieldStretch=yieldStress/modulus
 const tailFrom=.27
 return {modulus,yieldStress,yieldStretch,slope:fixed.yieldSlope,tailSlope:fixed.tailSlope,tailFrom,
  tailStress:yieldStress+fixed.yieldSlope*(tailFrom-yieldStretch),
  weakPerMm:-log(1-settings.weakShare)/testLength*Math.max(0,1-wet/weakVanish),
  snapShare:1-(1-wetSnapShare)*wet}
}

/** Pull that opens the curls of a hair to a given end distance.
 * @param {number} ratio - end distance over hair length, below 1 [ratio]
 * @param {number} rest - the same ratio without any pull [ratio]
 * @param {number} scale - force scale of the coil, see `coilScale` [N]
 * @returns {number} pull along the hair; negative when the coil is squeezed [N]
 * @equation F = Fc ( ((1 - x0)/(1 - x))^0.8 - 1 )
 * @source 06 equation A: exponent and factor from water-set coils (06-016), checked on one natural 4a, 4b and 4c hair (06-147)
 * @limits agrees with the natural hairs within a factor of 1.4 below 5 mN and 3 above; the squeezed side is an assumption
 */
export function coilForce(ratio,rest,scale){
 return scale*(pow((1-rest)/(1-ratio),fixed.coilExponent)-1)
}

/** End distance of a curled hair under a pull, as a share of its length.
 * @param {number} force - pull along the hair [N]
 * @param {number} rest - end distance over length without pull [ratio]
 * @param {number} scale - force scale of the coil [N]
 * @returns {number} end distance over hair length [ratio]
 * @equation x = 1 - (1 - x0)(1 + F/Fc)^(-1.25)
 * @source inverse of `coilForce`
 * @limits as `coilForce`
 */
export function coilRatio(force,rest,scale){
 return 1-(1-rest)*pow(1+force/scale,-1/fixed.coilExponent)
}

/** Force scale of a coil: how much pull it takes to open the curls.
 * @param {number} bending - bending stiffness about the thin axis [N mm2]
 * @param {number} rest - end distance over length without pull [ratio]
 * @param {number} radius - curl radius [mm]
 * @returns {number} force scale Fc [N]
 * @equation Fc = 0.6 E I k0^2, k0 = (1 - x0^2)/R (curvature of a helix)
 * @source 06 equation A, factor 0.6 (0.4 to 1.1) from 06-016 and 06-147
 * @limits the hair is treated as an even helix; real curls change direction
 */
export function coilScale(bending,rest,radius){
 const curvature=(1-rest*rest)/radius
 return fixed.coilFactor*bending*curvature*curvature
}

/** Stretch of the hair material under a stress.
 * @param {number} stress - pull over cross-section [MPa]
 * @param {object} fibre - result of `fibreState` [MPa]
 * @returns {number} stretch, 0.01 is one percent longer [ratio]
 * @equation three straight lines: E to yield, +66 MPa per unit stretch to 0.27, then +256 MPa per unit stretch
 * @source E 06-006, yield 06-010, places of the lines 06-058 (an assumption between measured points)
 * @limits strand-line-end: the last line runs on beyond 0.45, where sound hairs snap
 */
export function stretchAt(stress,fibre){
 if(stress<=fibre.yieldStress)return stress/fibre.modulus
 if(stress<=fibre.tailStress)return fibre.yieldStretch+(stress-fibre.yieldStress)/fibre.slope
 return fibre.tailFrom+(stress-fibre.tailStress)/fibre.tailSlope
}

/** Stress in the hair material at a stretch.
 * @param {number} stretch - 0.01 is one percent longer [ratio]
 * @param {object} fibre - result of `fibreState` [MPa]
 * @returns {number} pull over cross-section [MPa]
 * @equation inverse of `stretchAt`
 * @source as `stretchAt`
 * @limits as `stretchAt`
 */
export function stressAt(stretch,fibre){
 if(stretch<=fibre.yieldStretch)return stretch*fibre.modulus
 if(stretch<=fibre.tailFrom)return fibre.yieldStress+(stretch-fibre.yieldStretch)*fibre.slope
 return fibre.tailStress+(stretch-fibre.tailFrom)*fibre.tailSlope
}

/** Slide law of one root: how the pull grows while the hair travels out of the skin.
 * @param {number} hold - pull at which this root lets go [N]
 * @param {number} travelTest - travel at a pull of 0.0196 N [mm]
 * @param {number} travelRelease - travel at the moment of letting go [mm]
 * @returns {object} {length, force}: scale of the travel and of the pull; force 0 means a straight line with `length` in mm per N [mm, N]
 * @equation F = F0 (exp(s/L) - 1) through (travelTest, 0.0196 N) and (travelRelease, hold); for a weak hold F = 0.0196 s / travelTest
 * @source 05-55, 05-54, 35 hairs in thawed human skin (the first point); the shape and the second point are assumptions
 * @limits strand-slip-shape, strand-slip-weak
 */
export function slipLaw(hold,travelTest,travelRelease){
 if(!(travelRelease>travelTest))throw RangeError('A root must travel further at release than at 2 grams')
 const load=fixed.slipLoad,share=log(hold/load)
 // Below this hold no rising curve passes through both points. Such roots are
 // nearly loose, and follow the measured point along a straight line.
 if(!(hold>1.05*load*travelRelease/travelTest))return {length:travelTest/load,force:0}
 let rate=share/(travelRelease-travelTest)
 for(let k=0;k<30;k++){
  const miss=log(expm1(travelRelease*rate)/expm1(travelTest*rate))-share
  const step=miss/(travelRelease/(1-exp(-travelRelease*rate))-travelTest/(1-exp(-travelTest*rate)))
  rate-=step
  if(Math.abs(step)<1e-13*rate)return {length:1/rate,force:load/expm1(travelTest*rate)}
 }
 throw Error('The slide law did not settle for a hold of '+hold+' N')
}

/** Travel of the hair out of its follicle under a pull.
 * @param {number} force - pull along the hair [N]
 * @param {object} law - result of `slipLaw` [mm, N]
 * @returns {number} travel relative to the skin surface [mm]
 * @equation s = L ln(1 + F/F0), or s = length x F for a nearly loose root
 * @source as `slipLaw`
 * @limits strand-slip-springy: the same curve is used on the way back
 */
export function slipTravel(force,law){
 return law.force?law.length*log(1+force/law.force):law.length*force
}

/** Height of the small skin tent round one hair that the skin mesh does not show.
 * @param {number} force - pull along the hair [N]
 * @param {number} give - rise of the mesh node itself under one hair, measured once on the sheet [mm/N]
 * @returns {number} extra rise of the pore above the mesh [mm]
 * @equation t = 0.75 (F/0.0543)^(1/1.4) - give F, held at its highest value once the mesh rises faster than the tent
 * @source 06 equation D, fitted to forearm skin (06-047, 06-049, 06-050), with the force that head skin needs in the same suction test (02-P03); an assumption for the scalp
 * @limits strand-tent-hold, strand-tent-start
 */
export function tentTravel(force,give=0){
 const power=1/fixed.tentExponent,unit=fixed.tentForce,height=fixed.tentTravel
 let pull=force
 if(give>0)pull=Math.min(pull,Math.max(0,unit*pow(height*power/(unit*give),1/(1-power))-tentStart))
 return height*(pow((pull+tentStart)/unit,power)-pow(tentStart/unit,power))-give*pull
}

/** One random number for a hair that depends only on where its pore is.
 * @param {object} records - root records with `u` and `v` [rad]
 * @param {number} index - number of the hair in the records [none]
 * @param {number} salt - names the trait that is drawn [none]
 * @param {number} generation - 0 for the first hair of the pore, 1 for the next one [none]
 * @returns {number} evenly spread between 0 and 1, never 0 or 1 [none]
 * @equation hash of the pore place, rounded to 1e-7 rad (0.01 um on the scalp)
 * @source `uniform` in lab/cycles.js
 * @limits two hairs in exactly the same place get the same draw
 */
export function poreDraw(records,index,salt,generation=0){
 return uniform(round(records.u[index]*1e7),round(records.v[index]*1e7),salt^Math.imul(generation,0x6d2b79f5))+2**-33
}

/** Numbers of every hair: size, stiffness, root hold and the force and place at which it snaps.
 * @param {object} records - root records: u, v and everything in `rootKeys`; without `rootLength` a root has the usual length of its phase, without `weak` the draw comes from its place [rad, um, none, mm]
 * @param {object} settings - scalp settings, see evidence.js [as named there]
 * @param {object} options - may be left out [none]
 * @param {Float64Array} options.contour - hair length between pore and loc, 50 mm when left out [mm]
 * @param {Float64Array} options.generation - number of the hair in its pore: 0 for the first, 1 for the next [none]
 * @returns {object} typed arrays per hair: area, bending, axial, yieldN, coilN, slipLength, slipForce, hold, breakN, breakAt, weak; one value each: restRatio, curlRadius, fibre [mm2, N mm2, N, N, N, mm, N, N, N, mm, 0/1, ratio, mm, MPa]
 * @equation hold = middle value of the phase x holdFactor; slide = (travel at 2 grams - tent at 2 grams, travel at release) x root length / 3.4 mm; snap = (mean + SD z) x area of the usual hair / area of a 98 x 58 um hair; first weak place at -ln(1 - draw)/(weak places per mm)
 * @source hold 05-12, 05-40, 05-28; slide 05-55; snap 06-007, 06-009, 06-010; share of weak hairs 06-011; twists 06-056
 * @limits strand-snap-spread, strand-snap-floor, strand-weak-rule, strand-ready, strand-hold-wet, strand-knots, strand-slip-length
 */
export function hairLaw(records,settings,options={}){
 const count=records.wide.length,fibre=fibreState(settings)
 /** Makes an empty list with one place per hair.
  * @returns {Float64Array} zeros [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 const array=()=>new Float64Array(count)
 const area=array(),bending=array(),axial=array(),yieldN=array(),coilN=array(),slipLength=array(),slipForce=array()
 const hold=array(),breakN=array(),breakAt=array(),weak=new Uint8Array(count),restRatio=fixed.coilRest
 const middle=[settings.holdGrowing,settings.holdGrowing*fixed.holdShrinking,settings.holdResting]
 const usual=PI/4*settings.hairWide*settings.hairThin*1e-6,scale=settings.hairWide*settings.hairThin/(evidence.hairWide.value*evidence.hairThin.value)
 // The travel at 2 grams was read together with the skin around the pore. The tent has its own law, so only the rest is slide.
 const first20mN=settings.slipAt20mN-tentTravel(fixed.slipLoad)
 // Thick hairs are stronger. The published spread is the spread of the FORCE, so
 // thickness and material share it: a thicker hair takes its part of the same spread.
 // In the root records width and thickness share 80 % of their variance, so the
 // area varies by 2 sqrt(0.8) times the spread of one side.
 const both=Math.hypot(2*sqrt(.8)*settings.hairSpread,snapStressSpread)
 for(let i=0;i<count;i++){
  const wide=records.wide[i]*1e-3,thin=records.thin[i]*1e-3,round_=options.generation?.[i]??0
  area[i]=PI/4*wide*thin
  bending[i]=fibre.modulus*PI*wide*thin**3/64
  axial[i]=fibre.modulus*area[i]
  yieldN[i]=fibre.yieldStress*area[i]
  coilN[i]=coilScale(bending[i],restRatio,settings.curlRadius)
  hold[i]=records.phase[i]===readyPhase?fixed.holdReady*poreDraw(records,i,0x3c6ef372,round_):middle[records.phase[i]]*records.holdFactor[i]
  // A root gives in proportion to its own length. A resting one is short.
  const part=(records.rootLength?.[i]??(records.phase[i]>1?fixed.clubLength:fixed.rootLength))/fixed.rootLength // not a limit: roots without a length of their own get the usual one
  const slide=slipLaw(hold[i],first20mN*part,settings.slipAtRelease*part)
  slipLength[i]=slide.length;slipForce[i]=slide.force
  // Weak places lie at random along the hair. The first one decides: if it lies
  // between the pore and the loc the hair is weak, and that is where it snaps.
  const length=options.contour?.[i]??testLength
  const first=fibre.weakPerMm>0?-log(1-(records.weak?.[i]??poreDraw(records,i,0x510e527f,round_)))/fibre.weakPerMm:Infinity
  weak[i]=Number(first<length)
  const [mean,spread]=weak[i]?[settings.breakWeak,settings.breakWeakSpread]:[settings.breakNormal,settings.breakNormalSpread]
  const scatter=normalQuantile(poreDraw(records,i,0x1f83d9ab,round_))
  const grade=(log(area[i]/usual)+snapStressSpread*scatter)/both
  breakN[i]=gramForce*fibre.snapShare*scale*Math.max(.1*mean,mean+spread*grade)
  // A sound hair snaps at one of its twists, at random.
  const twists=Math.max(1,round(length/fixed.twistSpacing)),phase=poreDraw(records,i,0x5be0cd19,round_)*twists
  breakAt[i]=weak[i]?first:(Math.floor(phase)+phase%1)*length/twists
 }
 return {count,area,bending,axial,yieldN,coilN,slipLength,slipForce,hold,breakN,breakAt,weak,restRatio,curlRadius:settings.curlRadius,fibre}
}

/** All parts of many hairs in series, ready to be asked for force thousands of times.
 * @param {object} options - all inputs in one object [none]
 * @param {object} options.hairs - result of `hairLaw` [N, mm2]
 * @param {Float64Array} options.contour - hair length from pore to loc [mm]
 * @param {Float64Array} options.rest - end distance over length without pull [ratio]
 * @param {(number|Float64Array)} options.sheetGive - rise of the mesh node under one hair, one value or one per hair [mm/N]
 * @param {(Hold|null)} options.hold - how the loc holds every hair, see hold.js; null for hairs that are fixed at their end [none]
 * @returns {object} {count, start, coilN, give, hold, extension, compliance, forceAt, parts, at, pullAt, take, rested, relax, energy} [mm, N, N/mm, N mm]
 * @equation distance(F) = length x(F) (1 + stretch(F)) + slide(F) + tent(F) + what the loc has let out; the table stores ln(1 + F/unit) against distance, unit = force scale of the coil, 0.001 to 0.1 mN. A second table adds the way that the hold gives under a pull that is the largest so far
 * @source laws L8, L9 and L10 of the scalp plan; sources at `coilForce`, `stretchAt`, `slipLaw`, `tentTravel`; hold.js
 * @limits strand-table, strand-series, strand-line-end
 */
export function makeTies({hairs,contour,rest,sheetGive=0,hold=null}){
 const {count,area,bending,yieldN,slipLength,slipForce,fibre}=hairs,nodes=tableSteps+1
 const radius=hairs.curlRadius,coilN=new Float64Array(count),give=new Float64Array(count),step=new Float64Array(count),unit=new Float64Array(count)
 const placeIn=new Float64Array(count*nodes),slopeIn=new Float64Array(count*nodes),cell=new Uint8Array(count)
 // Where the loc lets hair out: the same tables with the hold in series, the distance up to which a hair has been drawn before, and the one from which on it slides.
 const placeOut=hold&&new Float64Array(count*nodes),slopeOut=hold&&new Float64Array(count*nodes),edge=hold&&new Float64Array(count),top=hold&&new Float64Array(count),gone=hold&&new Float64Array(count)
 const inverse=1/fixed.coilExponent,power=1/fixed.tentExponent
 for(let i=0;i<count;i++){
  coilN[i]=coilScale(bending[i],rest[i],radius)
  give[i]=typeof sheetGive==='number'?sheetGive:sheetGive[i]
  unit[i]=Math.min(unitRange[1],Math.max(unitRange[0],coilN[i]))
  step[i]=log(1+yieldN[i]/unit[i])/tableSteps
  for(let k=0;k<nodes;k++){
   const force=k===tableSteps?yieldN[i]:unit[i]*expm1(k*step[i])
   placeIn[i*nodes+k]=extension(i,force)
   slopeIn[i*nodes+k]=1/(compliance(i,force)*(force+unit[i]))
   if(!hold)continue
   placeOut[i*nodes+k]=placeIn[i*nodes+k]+hold.given(i,force)
   slopeOut[i*nodes+k]=1/((compliance(i,force)+hold.softness(i,force))*(force+unit[i]))
  }
  if(hold)bounds(i)
 }

 /** Works out at which distances a hair goes on being drawn out of its loc, and at which it slides.
  * @param {number} i - number of the hair [none]
  * @returns {undefined} fills gone, edge and top [mm]
  * @equation gone = what the loc has let out; edge = extension(largest pull so far) + gone; top = extension(F) + given(F) + slid at F = the pull at which it slides
  * @source this file, hold.js
  * @limits none
  */
 function bounds(i){
  const most=hold.most[i],bound=hold.bound[i]
  gone[i]=hold.loosened(i)
  edge[i]=extension(i,most)+gone[i]
  top[i]=bound===Infinity?Infinity:extension(i,bound)+hold.given(i,bound)+hold.slid[i]
 }

 /** Distance from pore to loc at which a hair pulls with a given force.
  * @param {number} i - number of the hair [none]
  * @param {number} force - pull [N]
  * @returns {number} distance between the skin point and the loc point [mm]
  * @equation length x(F) (1 + stretch(F)) + slide(F) + tent(F)
  * @source see `makeTies`
  * @limits strand-series
  */
 function extension(i,force){
  return contour[i]*coilRatio(force,rest[i],coilN[i])*(1+stretchAt(force/area[i],fibre))
   +(slipForce[i]?slipLength[i]*log(1+force/slipForce[i]):slipLength[i]*force)+tentTravel(force,give[i])
 }

 /** How fast that distance grows with the pull.
  * @param {number} i - number of the hair [none]
  * @param {number} force - pull [N]
  * @returns {number} give of the whole chain [mm/N]
  * @equation derivative of `extension`
  * @source calculus, checked against differences in the test
  * @limits at the start of flow the slope after the kink is returned
  */
 function compliance(i,force){
  const open=1+force/coilN[i],bare=(1-rest[i])*pow(open,-inverse),stress=force/area[i]
  const soft=1/(area[i]*(stress<=fibre.yieldStress*(1+1e-12)?fibre.modulus:stress<=fibre.tailStress?fibre.slope:fibre.tailSlope))
  const tent=fixed.tentTravel*power/fixed.tentForce*pow((force+tentStart)/fixed.tentForce,power-1)-give[i]
  return contour[i]*(bare*inverse/(open*coilN[i])*(1+stretchAt(stress,fibre))+(1-bare)*soft)
   +(slipForce[i]?slipLength[i]/(force+slipForce[i]):slipLength[i])+Math.max(0,tent)
 }

 /** Pull of one hair at a distance, solved without the table.
  * @param {number} i - number of the hair [none]
  * @param {number} distance - distance between pore and loc point, less what the loc has let out before [mm]
  * @param {boolean} out - true while the loc lets out more [none]
  * @returns {number} pull, 0 when the hair is loose [N]
  * @equation `extension`(F), with the way that the hold gives when `out`, = distance, solved by halving and Newton steps until a step is below 1e-12 of the force or the distance is met to rounding
  * @source see `makeTies`
  * @limits slower than `at`; used beyond the table and in tests
  */
 function forceAt(i,distance,out=false){
  if(distance<=extension(i,0))return 0
  let low=0,high=yieldN[i]
  /** Distance at a pull.
   * @param {number} force - pull [N]
   * @returns {number} distance [mm]
   * @equation see `forceAt`
   * @source this file
   * @limits none
   */
  const reach=force=>extension(i,force)+(out?hold.given(i,force):0)
  while(reach(high)<distance){low=high;high*=2}
  // Newton on the logarithm of the pull, kept inside a shrinking bracket.
  let force=low>0?low:.5*high
  for(let k=0;k<200;k++){
   const miss=reach(force)-distance
   // The distance is met to its last digit.
   if(Math.abs(miss)<=4e-16*distance)return force
   if(miss>0)high=force;else low=force
   let next=(force+unit[i])*exp(-miss/((compliance(i,force)+(out?hold.softness(i,force):0))*(force+unit[i])))-unit[i]
   if(!(next>low&&next<high))next=.5*(low+high)
   if(Math.abs(next-force)<=1e-12*(force+1e-9))return next
   force=next
  }
  return force
 }

 /** Where the give of one hair comes from at a pull.
  * @param {number} i - number of the hair [none]
  * @param {number} force - pull [N]
  * @returns {object} {coil, stretch, slip, tent}: each part measured from the loose hair [mm]
  * @equation the four terms of `extension`
  * @source see `makeTies`
  * @limits strand-series
  */
 function parts(i,force){
  const ratio=coilRatio(force,rest[i],coilN[i])
  return {coil:contour[i]*(ratio-rest[i]),stretch:contour[i]*ratio*stretchAt(force/area[i],fibre),
   slip:slipForce[i]?slipLength[i]*log(1+force/slipForce[i]):slipLength[i]*force,tent:tentTravel(force,give[i])}
 }

 let firm=0
 /** Pull of one hair from a table.
  * @param {number} i - number of the hair [none]
  * @param {number} reach - distance from skin point to loc point, less what the loc has let out before [mm]
  * @param {boolean} out - true while the loc lets out more [none]
  * @returns {number} pull; `firm` is set to its slope [N, N/mm]
  * @equation cubic curve in ln(1 + F/unit) between 41 points per hair, unit as in `makeTies`
  * @source see `makeTies`
  * @limits strand-table; a loose hair gives 0 and stiffness 0
  */
 function read(i,reach,out){
  const place=out?placeOut:placeIn,slope=out?slopeOut:slopeIn,row=i*nodes
  // A distance that is not a number must stay visible, so it is not taken for a loose hair.
  if(reach<=place[row]){firm=0;return 0}
  if(reach>=place[row+tableSteps]){
   // The hair has started to flow. Rare, so the exact law is used.
   const pull=forceAt(i,reach,out)
   firm=1/(compliance(i,pull)+(out?hold.softness(i,pull):0))
   return pull
  }
  let k=cell[i]
  while(reach<place[row+k])k--
  while(reach>=place[row+k+1])k++
  cell[i]=k
  const from=place[row+k],width=place[row+k+1]-from,t=(reach-from)/width,s=1-t
  const a=slope[row+k]*width,b=slope[row+k+1]*width,rise=step[i]
  const level=exp(k*rise+t*t*(3-2*t)*rise+t*s*(s*a-t*b))
  firm=unit[i]*level*(6*t*s*rise+a*s*(1-3*t)+b*t*(3*t-2))/width
  return unit[i]*(level-1)
 }

 /** Pull of one hair at its distance, in its loc as it was left.
  * @param {number} i - number of the hair [none]
  * @param {number} reach - distance from skin point to loc point [mm]
  * @returns {number} pull; `firm` is set to its slope [N, N/mm]
  * @equation up to `edge`: F(distance - gone); beyond, where the loc lets out more: F(distance - slid) from the second table; from `top` on the hair slides at one and the same pull
  * @source see `makeTies`
  * @limits hold-late, hold-plastic
  */
 function pullAt(i,reach){
  if(!hold)return read(i,reach,false)
  if(reach>=top[i]){firm=0;return hold.bound[i]}
  return reach>edge[i]?read(i,reach-hold.slid[i],true):read(i,reach-gone[i],false)
 }

 /** Notes in a balance that was found how far the loc has let out every hair.
  * @param {ArrayLike<number>} distance - distance from skin point to loc point, one per hair from `start` on [mm]
  * @param {object} options - may be left out [none]
  * @param {number} options.start - first place in the list [none]
  * @param {Float64Array} options.offset - distance to add per hair [mm]
  * @param {Uint8Array} options.alive - 0 for hairs that no longer hold [none]
  * @returns {number} largest length that a hair has come out further [mm]
  * @equation beyond `edge` the pull is the largest so far; beyond `top` the hair slides by what is left over
  * @source hold.js
  * @limits hold-plastic, hold-late
  */
 function take(distance,{start=0,offset=null,alive=null}={}){
  let far=0
  if(!hold)return far
  for(let i=0,j=start;i<count;i++,j++){
   const reach=distance[j]+(offset?offset[i]:0),before=gone[i] // not a limit: without a list of distances to add, none is added
   if(alive&&!alive[i]||!(reach>edge[i]))continue
   if(reach>=top[i])hold.slide(i,reach-extension(i,hold.bound[i]))
   else hold.take(i,pullAt(i,reach))
   bounds(i)
   if(gone[i]-before>far)far=gone[i]-before
  }
  return far
 }

 /** Takes the present distances as those at which the hairs have come to rest in their loc.
  * @param {ArrayLike<number>} distance - distance from skin point to loc point, one per hair [mm]
  * @param {Float64Array} offset - distance to add per hair; made smaller for a hair that had to slide on the way [mm]
  * @param {Uint8Array} alive - 0 for hairs that do not hold [none]
  * @returns {undefined} changes offset and the hold
  * @equation a hair cannot carry more than its hold, so its distance counts up to `top` only; then see `take`
  * @source the drawn pose is the resting pose: what the growth engine says lies in the loc, lies there now
  * @limits hold-plastic
  */
 function rested(distance,offset,alive){
  if(!hold)return
  for(let i=0;i<count;i++)if(alive[i]&&distance[i]+offset[i]>top[i])offset[i]=top[i]-distance[i]
  take(distance,{offset,alive})
  for(let i=0;i<count;i++)hold.first[i]=gone[i]
 }

 /** Goes back to an earlier state of all holds.
  * @param {object} saved - result of `hold.snapshot` [N, mm]
  * @returns {undefined} changes the hold and the distances that go with it
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 function relax(saved){
  if(!hold)return
  hold.restore(saved)
  for(let i=0;i<count;i++)bounds(i)
 }

 /** Pull and stiffness of all hairs at their present distances.
  * @param {Float64Array} distance - distance from skin point to loc point, one per hair from `start` on [mm]
  * @param {Float64Array} force - filled with the pull [N]
  * @param {Float64Array} stiffness - filled with the slope of the pull [N/mm]
  * @param {object} options - may be left out [none]
  * @param {number} options.start - first place in the three arrays [none]
  * @param {Float64Array} options.offset - distance to add per hair [mm]
  * @param {Uint8Array} options.alive - 0 for hairs that no longer hold [none]
  * @returns {number} sum of all pulls [N]
  * @equation see `read` and `pullAt`
  * @source see `makeTies`
  * @limits strand-table; a loose hair gives 0 and stiffness 0
  */
 function at(distance,force,stiffness,{start=0,offset=null,alive=null}={}){
  let sum=0
  for(let i=0,j=start;i<count;i++,j++){
   if(alive&&!alive[i]){force[j]=0;stiffness[j]=0;continue}
   const reach=distance[j]+(offset?offset[i]:0),pull=hold?pullAt(i,reach):read(i,reach,false)
   force[j]=pull;stiffness[j]=firm
   sum+=pull
  }
  return sum
 }

 /** Energy stored in one hair at a distance, counted from the loose hair.
  * @param {number} i - number of the hair [none]
  * @param {number} distance - distance between pore and loc point [mm]
  * @returns {number} stored energy [N mm]
  * @equation integral of the pull over the distance, 4-point Gauss rule on 2 pieces per table step; with a hold over the distance less what the loc has let out
  * @source calculus
  * @limits the slide in the follicle is counted as stored, see strand-slip-springy; what was drawn out of the loc is lost to friction and not counted
  */
 function energy(i,distance){
  const from=extension(i,0),force=hold?pullAt(i,distance):forceAt(i,distance)
  if(!(force>0))return 0
  if(hold)distance=extension(i,force)
  // Equal steps in ln(1 + F/unit) follow the bends of the curve. E = F d - integral of d dF.
  const top=log(1+force/unit[i]),pieces=Math.ceil(2*top/step[i])
  let complement=0
  for(let k=0;k<pieces;k++)for(const [x,w] of gauss){
   const level=(k+x)*top/pieces,pull=unit[i]*expm1(level)
   complement+=w*top/pieces*(pull+unit[i])*(extension(i,pull)-from)
  }
  return force*(distance-from)-complement
 }

 /** Distance at which a hair starts to pull.
  * @param {number} i - number of the hair [none]
  * @returns {number} distance between pore and loc point [mm]
  * @equation length x0
  * @source first point of the table
  * @limits none
  */
 const start=i=>placeIn[i*nodes]
 return {count,start,coilN,give,hold,extension,compliance,forceAt,parts,at,pullAt,take,rested,relax,energy}
}

/** Points and weights of a sum that replaces an integral from 0 to 1.
 * @returns {Array} four pairs of place and weight [none]
 * @equation 4-point Gauss-Legendre rule
 * @source textbook
 * @limits exact for polynomials up to degree 7
 */
const gauss=[[.06943184420297371,.17392742256872692],[.33000947820757187,.32607257743127307],
 [.6699905217924281,.32607257743127307],[.9305681557970263,.17392742256872692]]

/** How far a pulled-out stub still stands out of its follicle after the hair has snapped.
 * @param {number} slip - travel out of the follicle at the moment of snapping [mm]
 * @param {number} seconds - time since then [s]
 * @returns {number} travel that is left [mm]
 * @equation s(t) = s0 (0.5 exp(-t/0.3 s) + 0.5 exp(-t/120 s))
 * @source 05-57: a fast return in under a second, then a slow one over several minutes; the halves and both times are assumptions
 * @limits strand-stub
 */
export function stubRetreat(slip,seconds){
 return slip*(.5*exp(-seconds/.3)+.5*exp(-seconds/120))
}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {Array} [{id, where, what, why, effect, evidence}] [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'strand-table',where:'makeTies, at, forceAt, unitRange',what:'The pull is read from a table of 41 points per hair, joined by smooth curves. Its force unit lies between 0.001 and 0.1 mN. The exact solution, used above the start of flow, stops after at most 200 rounds.',why:'Solving the exact law for every hair takes far longer.',effect:'Largest error against the exact law, measured in the test: below 0.02 % of the pull above 0.05 mN, below 0.01 uN under it.',evidence:'derived'},
 {id:'strand-series',where:'makeTies.extension',what:'The four parts are added as if they lay on one straight line, and the piece of hair that slides out counts as straight.',why:'One number per hair keeps the skin solver fast.',effect:'A hair that leaves the pore at a sharp angle also presses on the rim of the pore. That sideways press is not modelled.',evidence:'assumption'},
 {id:'strand-line-end',where:'stretchAt',what:'The last straight line of the stretch curve runs on beyond a stretch of 0.45.',why:'The solver needs a pull for every distance.',effect:'Has no effect as long as failure is checked, because sound hairs snap before.',evidence:'assumption'},
 {id:'strand-wetness',where:'wetnessAt, fibreState',what:'Between room-dry and soaked every law is mixed along a straight line. Air below 60 % humidity counts as dry.',why:'Only the ends and a few points were measured.',effect:'At 82 % humidity the stiffness comes out as measured, because the scale is built on it.',evidence:'derived'},
 {id:'strand-wet-snap',where:'hairLaw',what:'Soaked hairs snap at 0.79 of the dry force.',why:'Measured on tightly curled African hair. A second study of one man found 0.97.',effect:'Not in the shared plan, added here. Wet hairs also have no early breaks, so on the whole fewer of them snap.',evidence:'measured'},
 {id:'strand-weak-rule',where:'hairLaw',what:'Weak places lie at random along the hair, so a longer hair is more often weak. The share falls in a straight line to zero at about 82 % humidity.',why:'The study that gives the share (06-011) does not print the length of its pieces; 50 mm is the length of an older one (06-004), which found 22 %. The straight line in water content is the finding of 06-011.',effect:'A 12 mm root piece is weak in 4 % of hairs, a 50 mm piece in 17 %, a 100 mm piece in 31 %.',evidence:'assumption'},
 {id:'strand-snap-spread',where:'hairLaw',what:'The published spread of the snapping force is kept as it is and shared between thickness and material.',why:'The source gives the spread of the force, not of the stress.',effect:'Within one head thick hairs are stronger, but less than in proportion to their area. When the usual hair of a head is made thicker, all its forces grow with the area.',evidence:'assumption'},
 {id:'strand-snap-place',where:'hairLaw',what:'A sound hair snaps at one of its twists, evenly drawn, one twist per 4 mm and at least one. Without a given length the hair counts as 50 mm long.',why:'Early breaks were seen at twists. Which twist goes first is not known.',effect:'Sets the length of the stub only, not the force.',evidence:'assumption'},
 {id:'strand-snap-floor',where:'hairLaw',what:'No hair snaps below a tenth of the mean force of its group.',why:'The bell curve would give a few negative forces.',effect:'Touches fewer than 3 hairs in 100,000.',evidence:'assumption'},
 {id:'strand-slip-shape',where:'slipLaw',what:'The slide follows an exponential curve through one measured point and an assumed travel at release, 2.5 mm for a usual growing root.',why:'Nobody has measured a curve on people.',effect:'Sets how evenly hairs share a pull: more travel, more even sharing.',evidence:'assumption'},
 {id:'strand-slip-weak',where:'slipLaw',what:'Roots that hold less than about 0.03 N slide along a straight line.',why:'No rising curve passes through both points.',effect:'Such a root lets go on a shorter way than the others.',evidence:'assumption'},
 {id:'strand-slip-springy',where:'slipTravel',what:'On the way back the hair slides in along the same curve at once.',why:'One energy for the whole scalp needs a curve without memory.',effect:'In cut-out skin only part of the travel came back at once and the rest took minutes. The model returns too fast.',evidence:'assumption'},
 {id:'strand-slip-length',where:'hairLaw',what:'The travel of a root is in proportion to its length: 2.5 mm at release for a growing root of 3.4 mm, 0.9 mm for a resting one of 1.25 mm.',why:'The one test on people did not separate growing and resting hairs. In pig skin resting hairs came out over a shorter way (3.0 against 4.8 mm). A root cannot slide further than it sits deep.',effect:'Resting hairs of a loc take up the pull earlier than growing ones and let go first.',evidence:'assumption'},
 {id:'strand-slip-rest',where:'hairLaw',what:'The travel measured at 2 grams (1.9 mm) is split: the height of the skin tent at that pull (0.36 mm) comes from the tent law, the rest is slide.',why:'In that test hair and root moved together, in thawed skin outside the body. How the travel is shared was not measured.',effect:'Living skin may let the hair slide less and lift more, or the other way round. The sum stays as measured.',evidence:'assumption'},
 {id:'strand-tent-hold',where:'tentTravel, compliance',what:'What the skin mesh already gives under one hair is taken off the tent, and the tent stops growing where the mesh would give more.',why:'The same skin must not be counted twice.',effect:'The mesh gives about 14 mm per newton under one hair (0.29 mm at 0.02 N). So at most a tenth of a millimetre is added here, below 0.02 N, and above that the lift under a single hair is that of the mesh.',evidence:'derived'},
 {id:'strand-tent-start',where:'tentTravel',what:'The first 0.01 mN of the tent law is made straight.',why:'The power law has no finite stiffness at zero.',effect:'Changes the height by at most a thousandth of a millimetre.',evidence:'derived'},
 {id:'strand-ready',where:'hairLaw',what:'Hairs that are ready to fall hold between 0 and 5 mN, evenly drawn.',why:'No force was ever published.',effect:'A clinical pull test removes most of them, as it should.',evidence:'assumption'},
 {id:'strand-hold-wet',where:'hairLaw',what:'Water, oil, warmth, the speed and the angle of the pull do not change the hold of a root.',why:'No measurement on people was found for water, oil, warmth and angle. Speed changed the hold by less than 0.02 N in the one test (05-43).',effect:'A fast tug and a slow pull come out alike. In tests faster pulls snapped more hairs (05-65).',evidence:'assumption'},
 {id:'strand-knots',where:'hairLaw',what:'Knots, hooked hairs, earlier wear and repeated pulls are left out.',why:'10 to 16 % of hairs have knots, but the strength lost at a knot was not measured.',effect:'Real hairs may snap earlier and more often near the loc.',evidence:'assumption'},
 {id:'strand-stub',where:'stubRetreat',what:'The stub draws back half at once and half over two minutes.',why:'Only the two time scales were described, no distances.',effect:'For the picture only. No force depends on it.',evidence:'assumption'}
]
