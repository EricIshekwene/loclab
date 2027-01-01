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
// Lengths in mm, forces in N, time in s, places in head axes.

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
  const {glide,place:{site}}=this,{body}=site
  for(let k=0;k<3;k++)body.shift[k]=shift[k]-glide[k]
  body.turn.set(turn)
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
