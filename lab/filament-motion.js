// The guide solver and recordings operate at 90 Hz. Advance each released
// hair four times over that same interval to reduce implicit time damping.
import {Quaternion,Vector3} from 'three'
import {stepFilament} from './filament.js'

const steps=4
/** Head frame that a released hair sees when the skin has carried its pore away.
 * The hair keeps the coordinates of its resting pore. The movement of the pore is
 * given to the frame instead, so the hair feels it like a movement of the head.
 * @param {object} head - {position, quaternion} of the head in the room [mm, none]
 * @param {(number[]|null)} shift - movement of the pore in head axes, null for none [mm]
 * @returns {object} {position, quaternion} [mm, none]
 * @equation position' = position + R shift
 * @source geometry
 * @limits the wall that keeps a hair out of the skin moves along but does not tilt
 */
export function movedHead(head,shift){
 if(!shift)return head
 const at=new Vector3(...shift).applyQuaternion(new Quaternion(...head.quaternion).normalize())
 return {position:head.position.map((x,k)=>x+at.getComponent(k)),quaternion:head.quaternion.slice()}
}
/** Guides as a hair with a moved pore sees them.
 * @param {object[]} strands - guides now [mm]
 * @param {(number[]|null)} shift - movement of the pore, null for none [mm]
 * @returns {object[]} the same guides, or copies moved back by the shift [mm]
 * @equation p - shift
 * @source geometry
 * @limits none
 */
export function movedGuides(strands,shift){
 return shift?strands.map(h=>({id:h.id,radii:h.radii,line:h.line.map(p=>[p[0]-shift[0],p[1]-shift[1],p[2]-shift[2]])})):strands
}
/** Moves one hair on by one step.
 * @param {object} state - its state, see lab/filament.js; changed in place [mm, mm/s]
 * @param {object} seen - {position, quaternion}: frame that carries the place where it is fixed, at the end of the step [mm, none]
 * @param {number} gravity - weight per mass [m/s2]
 * @param {(object|null)} held - {index, target}: point that is held, its wanted place in the frame [none, mm]
 * @param {object[]} obstacles - guides that it must not cross, as seen in the frame [mm]
 * @param {number} dt - length of the step [s]
 * @returns {undefined} changes state
 * @equation four steps of `stepFilament`, the frame moves evenly from where it was
 * @source this file
 * @limits obstacles and the held place stand still during the step
 */
export function advanceHair(state,seen,gravity,held,obstacles,dt=1/90){
 // stepFilament limits its internal timestep. Reject an unsupported caller
 // instead of silently integrating a different amount of physical time.
 if(!Number.isFinite(dt)||dt/steps<1/480||dt/steps>1/30)
   throw new RangeError('Four hair steps require a guide timestep from 1/120 to 1/7.5 s')
 const from=state.frame||seen,toPos=new Vector3().fromArray(seen.position),toRot=new Quaternion().fromArray(seen.quaternion).normalize()
 const pos=new Vector3().fromArray(from.position)
 const rot=new Quaternion().fromArray(from.quaternion).normalize()
 for(let i=1;i<=steps;i++){
   // Interpolate the rigid frame. The neighbouring guide envelopes and
   // requested grip target are held at the input sample for this tick.
   // stepFilament limits the grip speed independently at every substep.
   const f=i/steps
   const frame=i===steps ? seen : {
     position:pos.clone().lerp(toPos,f).toArray(),
     quaternion:rot.clone().slerp(toRot,f).toArray()
   }
   stepFilament(state,frame,gravity,held,dt/steps,obstacles)
 }
}
/** Moves all released hairs on by one step.
 * @param {object[]} records - released hairs: id, owner, state, shift = movement of its pore or nothing [mm]
 * @param {object[]} strands - guides now [mm]
 * @param {object} head - {position, quaternion} of the head in the room [mm, none]
 * @param {number} gravity - weight per mass [m/s2]
 * @param {(object|null)} hairGrab - {id, index, target}: hair in a hand, its held point, place of the hand [none, none, mm]
 * @param {number} dt - length of the step [s]
 * @returns {undefined} changes the state of every record
 * @equation see `advanceHair`
 * @source this file
 * @limits a hair whose loc is not on show stands still
 */
export function advanceReleased(records,strands,head,gravity,hairGrab=null,dt=1/90){
 if(!records?.length)return
 const owners=new Set(strands.map(h=>h.id))
 for(const {id,owner,state,shift=null} of records){
   // An isolated crop freezes records outside the crop, including velocity.
   if(!owners.has(owner))continue
   const grab=hairGrab?.id===id?hairGrab:null,held=grab&&shift?{...grab,target:grab.target.map((x,k)=>x-shift[k])}:grab
   advanceHair(state,movedHead(head,shift),gravity,held,movedGuides(strands.filter(h=>h.id!==owner),shift),dt)
 }
}
