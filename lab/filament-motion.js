// The guide solver and recordings operate at 90 Hz. Advance each released
// hair four times over that same interval to reduce implicit time damping.
import {Quaternion,Vector3} from 'three'
import {stepFilament} from './filament.js'

const steps=4
export function advanceReleased(records,strands,head,gravity,hairGrab=null,dt=1/90){
 if(!records?.length)return
 // stepFilament limits its internal timestep. Reject an unsupported caller
 // instead of silently integrating a different amount of physical time.
 if(!Number.isFinite(dt)||dt/steps<1/480||dt/steps>1/30)
   throw new RangeError('Four hair steps require a guide timestep from 1/120 to 1/7.5 s')
 const owners=new Set(strands.map(h=>h.id))
 const toPos=new Vector3().fromArray(head.position)
 const toRot=new Quaternion().fromArray(head.quaternion).normalize()
 for(const {id,owner,state} of records){
   // An isolated crop freezes records outside the crop, including velocity.
   if(!owners.has(owner))continue
   const obstacles=strands.filter(h=>h.id!==owner)
   const held=hairGrab?.id===id?hairGrab:null
   const from=state.frame||head
   const pos=new Vector3().fromArray(from.position)
   const rot=new Quaternion().fromArray(from.quaternion).normalize()
   for(let i=1;i<=steps;i++){
     // Interpolate the rigid frame. The neighbouring guide envelopes and
     // requested grip target are held at the input sample for this tick.
     // stepFilament limits the grip speed independently at every substep.
     const f=i/steps
     const frame=i===steps ? head : {
       position:pos.clone().lerp(toPos,f).toArray(),
       quaternion:rot.clone().slerp(toRot,f).toArray()
     }
     stepFilament(state,frame,gravity,held,dt/steps,obstacles)
   }
 }
}
