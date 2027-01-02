// A hand on a loc: how hard it pulls, and when the loc slips through the fingers.
//
// The hand holds one place of the loc. Between the neck of the loc and that place the loc gets
// a little longer under the pull. When the hand holds only a hair of the loc, this hair gives
// way too. Together they are one spring between the held place and the hand. The fingers hold
// up to a limit that was measured (setting gripLimit). Beyond it the loc slips through them.
//
// The law is used in two places. In rods.js the hand pulls at the loc. In index.js it pulls,
// through the loc, at the neck and the skin. Their balance has to be found together with the
// hand: a hand that is held still gives way a little when the skin comes after it, and the pull
// falls. `Taut` says by how much.
//
// Lengths in mm, forces in N.

const {abs,exp,log,max,min,pow,sqrt}=Math

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {near: shortest piece of loc between neck and hand that gives way [mm]; soft: share of the largest hold within which the fingers begin to slip, on both sides of it [share]; slack: power of the pull with which the slack of a loc goes away as long as nothing is known about it [none]; power: smallest and largest power that is taken from what is known [none]; least: smallest pull to which slack is related [N]; tries: rounds in which the pull for a distance is looked for [none]}
 * @equation none, choices
 * @source near: about the part of a loc that lies between two fingers; slack: a stiff thread that leaves its clamp at an angle, see `Taut`
 * @limits grip-near, grip-soft, grip-taut, grip-tries
 */
export const choices={near:10,soft:.1,slack:.5,power:[.3,3],least:1e-3,tries:80}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'grip-near',where:'springOf, choices.near',what:'The piece of loc that gets longer between neck and hand counts as at least 10 mm long.',why:'The stretch of a shorter piece was never measured, and with no length at all it would be stiff without end.',effect:'A hand that holds the loc right above its root hairs is a spring of 40 N per mm: at 14 N it lies a third of a millimetre further out than the place it holds.',evidence:'assumption'},
 {id:'grip-soft',where:'pullOf, slipAt, choices.soft',what:'The fingers do not let go all at once. From 90 % of the largest hold on the pull grows more and more slowly, and the loc slips when it would have to be 110 % without that.',why:'Only the largest hold was measured. A sharp corner in this law makes the search for a balance jump to and fro: with it one step took 509 rounds and failed.',effect:'Just before it slips, a held loc lies up to a tenth further behind the hand than with a sharp corner. The largest hold itself is not changed.',evidence:'assumption'},
 {id:'grip-taut',where:'Taut, choices.power, choices.slack',what:'How the slack of a bent loc goes away under a growing pull is written as a power of the pull. The power is the one that gives the stiffness of the loc at that moment, but at least 0.3 and at most 3.',why:'A stiff thread that leaves its clamp at an angle loses slack with the power 1/2, one that hangs through or is curved by nature with the power 2. A loc does both.',effect:'While the skin looks for its balance, the pull for a distance other than the present one is a guess. Its size and its change at the present distance are right, and the loc itself is worked out again right after.',evidence:'derived'},
 {id:'grip-strut',where:'pushesBack, Scalp.follows',what:'A loc that is pressed between hand and root like a strut pushes its root on in the direction in which the root gives way. The skin looks for its balance without this part. It comes with the next step of the loc.',why:'A push that grows with the way has no balance: two pressed locs of a year sent the root 400 m away, and the skin law, which grows exponentially, to 1e55 N.',effect:'In the 1/90 to 1/30 s until the next balance a root under a pressed loc gives way a little less than it would.',evidence:'derived'},
 {id:'grip-tries',where:'Taut.pull, choices.tries, choices.least',what:'The pull that belongs to a distance is looked for in at most 80 rounds, between a give of a billionth of a millimetre and the one at which the loc slips. Slack is related to a pull of at least 0.001 N.',why:'The equation has no solution in closed form.',effect:'None: in 2,735 tried cases the search ended after 2 to 52 rounds.',evidence:'derived'}
]

/** The spring between the held place of a loc and the hand.
 * @param {number} free - length of loc between its stiff first piece and the held place [mm]
 * @param {object} settings - scalp settings
 * @param {number} settings.locPull - pull that makes a loc 1 % longer [N]
 * @param {number} settings.gripLimit - pull at which a loc slips through the fingers [N]
 * @param {(object|null)} rope - {length, give, limitN} of the hairs between loc and hand when the hand holds only them: distance that they span without a pull [mm], how much longer they get [mm/N], pull at which one of them gives [N]; null for fingers on the loc itself
 * @returns {object} {long: distance between the held place and the hand without a pull [mm], stiff: spring [N/mm], most: pull at which something slips [N]}
 * @equation 1 / stiff = max(near, free) / (100 locPull) + give; most = smaller of both limits
 * @source gripLimit: 07-H20 through evidence.js; locPull is an assumption; two springs in a row (established)
 * @limits grip-near
 */
export function springOf(free,{locPull,gripLimit},rope=null){
 return {long:rope?rope.length:0,stiff:1/(max(choices.near,free)/(100*locPull)+(rope?rope.give:0)),most:rope?min(gripLimit,rope.limitN):gripLimit}
}

/** Pull of the hand for the way by which the held place lies behind it.
 * @param {number} gap - that way, beyond the length of a hair in between [mm]
 * @param {number} stiff - spring of the hand, see `springOf` [N/mm]
 * @param {number} most - pull at which the loc slips [N]
 * @param {ArrayLike<number>} out - receives the pull and how fast it grows [N, N/mm]
 * @returns {ArrayLike<number>} out [N, N/mm]
 * @equation with x = stiff gap / most and r = `choices.soft`: pull = most x up to x = 1 - r; most (x - (x - 1 + r)^2 / (4 r)) up to x = 1 + r; then most
 * @source a spring that gives way at a limit (established), its corner replaced by a parabola that meets both lines without a kink
 * @limits grip-soft
 */
export function pullOf(gap,stiff,most,out){
 const x=stiff*gap/most,r=choices.soft,over=x-1+r
 if(!(gap>0)){out[0]=0;out[1]=0}
 else if(over<=0){out[0]=stiff*gap;out[1]=stiff}
 else if(x<1+r){out[0]=most*(x-over*over/(4*r));out[1]=stiff*(1-over/(2*r))}
 else{out[0]=most;out[1]=0}
 return out
}

/** Way behind the hand that belongs to a pull: `pullOf` the other way round.
 * @param {number} pull - pull of the hand, at most `most` [N]
 * @param {number} stiff - spring of the hand, see `springOf` [N/mm]
 * @param {number} most - pull at which the loc slips [N]
 * @returns {number} the way [mm]
 * @equation with y = pull / most and r = `choices.soft`: y most / stiff up to y = 1 - r; then (1 + r - 2 r sqrt((1 - y) / r)) most / stiff
 * @source `pullOf`, solved for the way
 * @limits grip-soft
 */
export function gapAt(pull,stiff,most){const r=choices.soft,y=pull/most;return (y<=1-r?y:1+r-2*sqrt(r*max(0,1-y)))*most/stiff} // not a limit: no pull is larger than the largest hold, only rounding could make it so

/** Way behind the hand at which the loc begins to slip through the fingers.
 * @param {number} stiff - spring of the hand, see `springOf` [N/mm]
 * @param {number} most - pull at which the loc slips [N]
 * @returns {number} the way [mm]
 * @equation (1 + r) most / stiff, the end of the round corner of `pullOf`
 * @source `pullOf`
 * @limits grip-soft
 */
export const slipAt=(stiff,most)=>(1+choices.soft)*most/stiff

/** What a pull at one point of a body does to the body: its load, and how the load changes when the body moves.
 * @param {object} pull - the pull
 * @param {number} pull.size - how strong it is [N]
 * @param {number} pull.hard - how fast it grows when the point goes away from the hand [N/mm]
 * @param {number} pull.far - distance between the point and the hand [mm]
 * @param {ArrayLike<number>} pull.way - unit direction from the point to the hand [none]
 * @param {ArrayLike<number>} pull.arm - place of the point seen from the middle of the body [mm]
 * @returns {object} {load: three forces and three moments about that middle [N, N mm], stiff: 6 x 6, by rows; a small movement (shift, turn) changes the load by -stiff times it [N/mm, N, N mm]}
 * @equation force f = size way, moment arm x f; stiff = P^T (hard way way^T + size / far (1 - way way^T)) P + the part of the turning arm, (f . arm) 1 - (f arm^T + arm f^T) / 2 for the turns; P = (1, -[arm]x)
 * @source first and second derivative of the energy of a spring between two points; the same as `bodyStiffness` in skin.js
 * @limits none
 */
export function pointPull({size,hard,far,way,arm}){
 const [x,y,z]=arm,f=[size*way[0],size*way[1],size*way[2]],side=far>0?size/far:0,P=[1,0,0,0,z,-y, 0,1,0,-z,0,x, 0,0,1,y,-x,0],stiff=new Float64Array(36) // not a limit: a point in the hand has no direction to it, see `firm` in site.js
 for(let r=0;r<6;r++)for(let c=0;c<6;c++){
  let sum=0
  for(let a=0;a<3;a++)for(let b=0;b<3;b++)sum+=P[6*a+r]*((a===b?side:0)+(hard-side)*way[a]*way[b])*P[6*b+c] // not a limit: ones on the diagonal
  stiff[6*r+c]=sum
 }
 const along=f[0]*x+f[1]*y+f[2]*z
 for(let r=0;r<3;r++)for(let c=0;c<3;c++)stiff[6*(3+r)+3+c]+=(r===c?along:0)-(f[r]*arm[c]+arm[r]*f[c])/2 // not a limit: ones on the diagonal
 return {load:Float64Array.of(...f,y*f[2]-z*f[1],z*f[0]-x*f[2],x*f[1]-y*f[0]),stiff}
}

/** The pull of a held loc at its neck while the neck comes closer to the hand or goes away from it. A loc is never quite straight: first its slack goes away, and the last bit of it needs more and more pull. */
export class Taut{
 /** Learns from the loc how it pulls now.
  * @param {object} now - loc and hand at this moment [see below]
  * @param {number} now.stiff - spring of the hand, see `springOf` [N/mm]
  * @param {number} now.most - pull at which the loc slips through the fingers [N]
  * @param {number} now.gap - way by which the held place lies behind the hand, beyond the length of a hair in between [mm]
  * @param {number} now.over - straight distance from the neck to the hand - length of loc and hair between them; less than `gap` as long as the loc is bent [mm]
  * @param {number} now.pull - pull along this line, as the hand feels it [N]
  * @param {number} now.hard - how fast that pull grows with the distance [N/mm]
  * @param {number} now.share - share of the pull of the hand that arrives at the neck; the head takes up the rest by friction [share]
  * @param {boolean} now.straight - true when the hand holds the stiff piece itself: nothing in between can be slack [none]
  * @returns {Taut} the law
  * @equation slack left = gap - over; it goes away as (pull now / pull)^power; power = (1 / hard - give of the hand) pull / slack, so that the law has the pull and the stiffness of the loc at this moment. more = over + slack - `gapAt`(pull now), so that it has them at the distance of this moment, also when less arrives here than the hand pulls with, as in a loc that is bent tightly in the hand, or when the way from neck to hand, which is worked out on a smooth head, is longer than the loc that spans it. That counts as length of the loc, not as pull
  * @source power 1/2: shortening of a stiff thread whose end leaves its clamp at an angle a, a^2 sqrt(B / T) / 4; power 2: a thread that hangs through by w L^2 / (8 T) is 8 / 3 of the square of this sag over L shorter (both established)
  * @limits grip-taut, grip-tries
  */
 constructor({stiff,most,gap,over,pull,hard,share,straight=false}){
  const base=max(choices.least,min(most,pull)),slack=straight?0:max(0,gap-over),r=choices.soft,y=base/most // not a limit: a loc cannot be longer than the way it spans and the hand together
  // How much the hand gives way per newton at this pull: the inverse of the slope of `pullOf`.
  const give=(y<=1-r?1:y<1?sqrt(r/(1-y)):Infinity)/stiff
  const [low,high]=choices.power,power=hard>0&&slack>0&&give<Infinity?(1/hard-give)*base/slack:choices.slack
  Object.assign(this,{stiff,most,share,base,slack,more:over+slack-gapAt(base,stiff,most),power:power>low?min(high,power):low,slope:0,rounds:0})
 }
 /** Pull at the neck for another distance.
  * @param {number} over - distance from the neck to the hand - length of loc and hair between them [mm]
  * @returns {number} pull at the neck [N]; `slope` holds afterwards how fast it grows with the distance [N/mm], `rounds` in how many rounds it was found [none]
  * @equation g - slack (base / T(g))^power = over - more, solved for the gap g of the hand, T = `pullOf`; pull = share T(g). Newton's method for log g inside a bracket
  * @source `pullOf`; root finding (established)
  * @limits grip-tries
  */
 pull(over){
  const {stiff,most,slack,base,power,share}=this,at=[0,0]
  over-=this.more
  this.rounds=0
  if(!(slack>0)){pullOf(over,stiff,most,at);this.slope=share*at[1];return share*at[0]}
  let low=log(1e-9),high=log(slipAt(stiff,most)),w=min(high,log(base/stiff)),rate=0,rounds=0
  /** How far a gap of the hand misses the asked distance.
   * @param {number} w - logarithm of the gap [log mm]
   * @returns {number} distance that belongs to it - asked distance [mm]
   * @equation see `pull`
   * @source this file
   * @limits none
   */
  const miss=w=>{
   const gap=exp(w)
   pullOf(gap,stiff,most,at)
   const left=slack*pow(base/at[0],power)
   rate=left*power/at[0]*at[1]+1
   return gap-left-over
  }
  this.slope=0
  if(miss(high)<=0)return share*most
  if(miss(low)>=0)return 0
  for(let last=high-low;rounds<choices.tries;rounds++){
   const off=miss(w)
   if(off>0)high=w;else low=w
   let next=w-off/(rate*exp(w))
   if(!(next>low&&next<high)||abs(next-w)>last/2)next=(low+high)/2
   last=abs(next-w);w=next
   if(last<1e-13*abs(w)+1e-14)break
  }
  miss(w)
  this.slope=share*at[1]/rate;this.rounds=rounds
  return share*at[0]
 }
}

/** The part of a stiffness that pushes back. A loc that is pressed against its root like a strut pushes its neck on in the direction in which it gives way, and no balance can be looked for along such a push: it only grows.
 * @param {Float64Array} stiff - 6 x 6 by rows, for three shifts and three small turns [N/mm, N, N mm]
 * @param {number} arm - distance at which a turn counts like a shift [mm]
 * @returns {Float64Array} 6 x 6 by rows, symmetric, without a direction in which it is negative [N/mm, N, N mm]
 * @equation S = sum of s_i v_i v_i^T with turns measured at the arm; result = the same sum over s_i > 0
 * @source turns of Jacobi (established); the part that pushes on is left to the next step
 * @limits grip-strut
 */
export function pushesBack(stiff,arm){
 const A=new Float64Array(36),V=new Float64Array(36),out=new Float64Array(36),wide=[1,1,1,arm,arm,arm]
 for(let r=0;r<6;r++){V[7*r]=1;for(let c=0;c<6;c++)A[6*r+c]=(stiff[6*r+c]+stiff[6*c+r])/2/(wide[r]*wide[c])}
 for(let round=0;round<30;round++){
  let off=0,all=0
  for(let r=0;r<6;r++)for(let c=0;c<6;c++){all+=A[6*r+c]**2;if(r!==c)off+=A[6*r+c]**2}
  if(off<=1e-24*all)break
  for(let p=0;p<5;p++)for(let q=p+1;q<6;q++){
   const b=A[6*p+q]
   if(b===0)continue
   const lean=(A[7*q]-A[7*p])/(2*b),t=(lean<0?-1:1)/(abs(lean)+sqrt(lean*lean+1)),c=1/sqrt(t*t+1),s=t*c
   for(let k=0;k<6;k++){const x=A[6*k+p],y=A[6*k+q];A[6*k+p]=c*x-s*y;A[6*k+q]=s*x+c*y}
   for(let k=0;k<6;k++){const x=A[6*p+k],y=A[6*q+k];A[6*p+k]=c*x-s*y;A[6*q+k]=s*x+c*y}
   for(let k=0;k<6;k++){const x=V[6*k+p],y=V[6*k+q];V[6*k+p]=c*x-s*y;V[6*k+q]=s*x+c*y}
  }
 }
 for(let i=0;i<6;i++)if(A[7*i]>0)for(let r=0;r<6;r++)for(let c=0;c<6;c++)out[6*r+c]+=A[7*i]*V[6*r+i]*V[6*c+i]*wide[r]*wide[c]
 return out
}
