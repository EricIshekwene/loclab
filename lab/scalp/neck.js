// The neck of a loc, as the springy rods of the locs see it.
//
// A loc stands on several hundred root hairs. They are so soft and so light that loc and neck
// have to be solved in one go: if each answered the other a moment later, the loc would swing
// up by itself. So a loc leads its neck, also while a hand holds it. rods.js asks here how hard
// root hairs, standing hairs and skin push in a trial pose, moves loc and neck together, and
// says where the neck has gone. Every 1/30 s index.js then lets the skin find its new shape
// there. While a hand holds the loc, skin, neck and loc find their balance together, because a
// hard pull moves the skin as well (`follows` in index.js).
//
// A part of a loc that was cut off has no root. `LooseEnd` answers in the same way for it: no
// hair pushes, and all that is left to say is how the part spins about itself.
//
// Lengths in mm, forces in N, time in s, places in head axes.
import {afterTurn} from './turn.js'

const {atan2}=Math

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'neck-spin',where:'LooseEnd.push, LooseEnd.end',what:'A part of a loc that was cut off turns about itself as one body. Its whole inertia against that turn sits in its first piece, and the turn does not change the way in which the part tumbles.',why:'A twist runs along 10 cm of a loc in less than 0.01 s, and a loc is thin: for a part of 8 cm the inertia against a turn about itself is an eightieth of the one against tumbling.',effect:'None that can be seen. Friction on the skin and on other locs does not roll the part, see rod-touch.',evidence:'derived'},
]

/** One neck, in the hands of the rods. */
export class Neck{
 /** Connects a loc with its place on the scalp.
  * @param {object} scalp - the living scalp of index.js [none]
  * @param {object} loc - entry of its `locs` [none]
  * @param {object} place - entry of its `sites` for this loc [none]
  * @returns {Neck} the neck, with a scalp that does not glide under it yet
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 constructor(scalp,loc,place){Object.assign(this,{scalp,loc,place});this.glide=[0,0,0]}
 /** Middle of the neck at rest.
  * @returns {ArrayLike<number>} x, y, z [mm]
  * @equation none, bookkeeping
  * @source roots.js
  * @limits none
  */
 get origin(){return this.loc.origin}
 /** Load of the loc on its neck in the resting pose, as the scalp counts it.
  * @returns {object} {force, moment} about the middle of the neck [N, N mm]
  * @equation see `locLoad` in carry.js
  * @source carry.js
  * @limits none
  */
 get rest(){return this.loc.rest}
 /** Movement of the middle of the neck since rest.
  * @returns {number[]} x, y, z [mm]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 get shift(){return this.loc.shift}
 /** Turn of the neck since rest.
  * @returns {number[]} unit quaternion w, x, y, z [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 get turn(){return this.loc.turn}
 /** Starts a piece of time.
  * @param {number} t - its length [s]
  * @param {ArrayLike<number>} extra - constant force and moment on the neck, on top of what holds it at rest [N, N mm]
  * @returns {undefined} sets the spring and the drag of the standing hairs
  * @equation see `brace` in site.js
  * @source site.js
  * @limits site-drag
  */
 begin(t,extra){this.place.site.lead(t,extra)}
 /** Push on the neck in a trial pose.
  * @param {ArrayLike<number>} shift - movement of the middle of the neck since rest [mm]
  * @param {ArrayLike<number>} turn - its turn, unit quaternion w, x, y, z [none]
  * @param {Float64Array} push - receives three forces and three moments about the middle of the neck where it then is [N, N mm]
  * @param {Float64Array} hold - receives the 6 x 6 stiffness, by rows [N/mm, N, N mm]
  * @param {boolean} careful - true lifts the part of the stiffness that can be negative [none]
  * @returns {undefined} fills push and hold
  * @equation see `neckOver` in skin.js; a place that the hand has left moves on top of the gliding scalp
  * @source skin.js
  * @limits site-led
  */
 push(shift,turn,push,hold,careful){
  const {glide}=this
  this.place.site.pushOn([shift[0]-glide[0],shift[1]-glide[1],shift[2]-glide[2]],turn,push,hold,careful)
 }
 /** Ends a piece of time, with the neck in the pose of the last call of `push` or of `put`.
  * @param {ArrayLike<number>} shift - movement of the middle of the neck since rest [mm]
  * @param {ArrayLike<number>} turn - its turn, unit quaternion w, x, y, z [none]
  * @returns {undefined} remembers how far the neck has moved against the skin, for the drag of the standing hairs, and how far the loc has let out its root hairs
  * @equation see `swayed` and `slip` in site.js
  * @source site.js
  * @limits site-drag
  */
 end(shift,turn){
  const {glide,place:{site}}=this
  site.put([shift[0]-glide[0],shift[1]-glide[1],shift[2]-glide[2]],turn)
  site.swayed();site.slip(site.under.now)
 }
 /** Says where the neck is now.
  * @param {ArrayLike<number>} shift - movement of the middle of the neck since rest [mm]
  * @param {ArrayLike<number>} turn - its turn, unit quaternion w, x, y, z [none]
  * @returns {undefined} moves the root of the loc for everybody who asks the scalp for it
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 put(shift,turn){this.scalp.putRoot(this.loc,shift,turn)}
 /** Says that the loc has come to rest.
  * @param {boolean} home - true when it is back in its place, false when it lies elsewhere, on other locs or on the head [none]
  * @returns {undefined} at home the scalp balances skin and neck together from the next balance on, under the load of the resting pose; elsewhere the loc keeps its neck where it is
  * @equation none, bookkeeping
  * @source this file
  * @limits scalp-away
  */
 sleep(home){
  const {place,loc,glide}=this
  place.asked=false;place.home=home
  if(home){place.lead=false;place.sleeps=null;place.site.regain()}
  else place.sleeps={push:Array.from(place.site.stand(loc.shift.map((x,k)=>x-glide[k]),loc.turn)),stirs:false}
 }
}

/** The inner end of a part of a loc that was cut off. rods.js moves it like a neck that no hair holds: the first piece of the part is a stiff body, which shifts and turns freely. */
export class LooseEnd{
 /** Takes over where the first piece is now.
  * @param {object} options - the first piece of the part [see below]
  * @param {ArrayLike<number>} options.origin - its first joint in the resting pose [mm]
  * @param {ArrayLike<number>} options.axis - its direction there [none]
  * @param {ArrayLike<number>} options.shift - how far that joint is from there now [mm]
  * @param {ArrayLike<number>} options.turn - how the piece is turned against the resting pose, w, x, y, z [none]
  * @param {number} options.inertia - inertia of the whole part against a turn about itself [N mm s2]
  * @param {number} options.spin - how fast it turns about itself [rad/s]
  * @returns {LooseEnd} the loose end
  * @equation none, bookkeeping
  * @source this file
  * @limits neck-spin
  */
 constructor({origin,axis,shift,turn,inertia,spin=0}){
  Object.assign(this,{origin:Array.from(origin),axis:Array.from(axis),shift:Array.from(shift),turn:Array.from(turn),inertia,spin})
  this.from=this.turn.slice();this.t=1
 }
 /** Starts a piece of time.
  * @param {number} t - its length [s]
  * @returns {undefined} remembers it, and how the part is turned now
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 begin(t){this.t=t;this.from=this.turn.slice()}
 /** Where the first piece points when the part is turned like this.
  * @param {ArrayLike<number>} turn - turn against the resting pose, w, x, y, z [none]
  * @returns {number[]} direction of the piece in head axes [none]
  * @equation q a q^-1
  * @source algebra of quaternions
  * @limits none
  */
 along(turn){return afterTurn(afterTurn(turn,[0,...this.axis]),turn,-1).slice(1)}
 /** How far has the part turned about itself since the piece of time began?
  * @param {ArrayLike<number>} turn - turn against the resting pose now, w, x, y, z [none]
  * @param {number[]} way - direction of its first piece now [none]
  * @returns {number} angle, right-handed about that direction [rad]
  * @equation d = turn now (turn then)^-1; angle = 2 atan2(d.way, d.w)
  * @source every turn is a swing followed by a twist about the axis that the swing has reached
  * @limits none
  */
 angle(turn,way){
  const [w,x,y,z]=afterTurn(turn,this.from,-1),sign=w<0?-1:1
  return 2*atan2(sign*(x*way[0]+y*way[1]+z*way[2]),sign*w)
 }
 /** What acts on the first piece in a trial pose: nothing but its own inertia against the turn about itself. Its weight and the rest of its inertia hang on its joints, see `Rod.gather`.
  * @param {ArrayLike<number>} shift - way of the first joint from the resting pose, not needed here [mm]
  * @param {ArrayLike<number>} turn - turn of the trial pose, w, x, y, z [none]
  * @param {Float64Array} push - receives force and moment [N, N mm]
  * @param {Float64Array} hold - receives how they give way when the piece moves, 6 x 6 [N/mm, N, N mm]
  * @returns {undefined} fills push and hold
  * @equation moment = -inertia (angle / t - spin) / t about the piece; hold = inertia / t^2 about the piece
  * @source Newton's law for a turn, implicit Euler
  * @limits neck-spin
  */
 push(shift,turn,push,hold){
  const {inertia,spin,t}=this,a=this.along(turn),k=inertia/(t*t),moment=-k*(this.angle(turn,a)-spin*t)
  push.fill(0);hold.fill(0)
  for(let c=0;c<3;c++){
   push[3+c]=moment*a[c]
   for(let e=0;e<3;e++)hold[6*(3+c)+3+e]=k*a[c]*a[e]
  }
 }
 /** Ends a piece of time: this is where the first piece has gone.
  * @param {ArrayLike<number>} shift - way of the first joint from the resting pose [mm]
  * @param {ArrayLike<number>} turn - turn against the resting pose, w, x, y, z [none]
  * @returns {undefined} sets shift, turn and spin
  * @equation spin = angle / t
  * @source implicit Euler
  * @limits neck-spin
  */
 end(shift,turn){
  this.spin=this.angle(turn,this.along(turn))/this.t
  this.put(shift,turn)
 }
 /** Takes a new place over.
  * @param {ArrayLike<number>} shift - way of the first joint from the resting pose [mm]
  * @param {ArrayLike<number>} turn - turn against the resting pose, w, x, y, z [none]
  * @returns {undefined} sets shift and turn
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 put(shift,turn){this.shift=Array.from(shift);this.turn=Array.from(turn)}
 /** The part has come to rest.
  * @returns {undefined} no spin is left
  * @equation spin = 0
  * @source this file
  * @limits none
  */
 sleep(){this.spin=0}
}
