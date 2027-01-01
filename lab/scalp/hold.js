// How a loc holds one of its own hairs.
//
// A root hair does not end where the loc takes hold of it. It runs on inside the loc, in curls, and other
// hairs hold it there: every winding and every millimetre takes a part of its pull away. So when the hair
// is pulled, the curls next to the place where it goes in are drawn straight first, and the pull reaches
// further in the harder it gets. Once it has reached the end of the hair, the whole hair slides, and the
// part that is still inside holds less and less. What holds the hair is friction. So what has been drawn
// out of a loc does not go back in by itself: afterwards the hair between skin and loc is longer.
//
// The growth engine (lab/hair/roots.js) counts the windings and the hair of every root hair of a loc that it has
// grown, and says at which pull it starts to slide and how far it has given until then. Both follow from
// pulls that were solved hair by hair. Locs of the older kind are drawn without what lies inside. For them
// nobody knows the hold, and their hairs never slide (see `roots-caught` in roots.js).
//
// Lengths in mm, forces in N.

const {abs,log1p,max,min}=Math

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {Array} [{id, where, what, why, effect, evidence}] [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'hold-even',where:'Hold',what:'What holds a hair inside its loc is spread evenly over the hair that lies there.',why:'The growth engine counts windings and length from the place where the hair goes in to its tip and gives one force for all of them.',effect:'In truth a winding holds in one place. Hairs with few windings would let go in steps.',evidence:'assumption'},
 {id:'hold-plastic',where:'Hold.take',what:'Hair that was drawn out of the loc stays out when the pull ends. Its curls do not draw it back.',why:'The friction that held the hair on the way out holds it on the way back. By the same law the curls would take back about a twentieth of the way after a pull of 50 times the force that opens them, and half of it after a very small one.',effect:'After a hard pull the loc hangs on longer root hairs and comes to rest a little further out. After gentle pulls it is a few hundredths of a millimetre at most.',evidence:'derived'},
 {id:'hold-start',where:'Hold.constructor, makeTies',what:'In the resting pose no hair has ever been pulled harder than by what it carries there.',why:'How much hair washing, sleeping and retwisting have drawn out of the loc before is not known. The growth engine counts the hair that lies in the loc as it has grown.',effect:'The first pull of a day draws more hair out than it would in a loc that somebody has just pulled.',evidence:'assumption'},
 {id:'hold-knot',where:'Hold',what:'A hair with a knot inside the loc neither gives nor slides there.',why:'Where the knot sits between the place where the hair goes in and its tip is not handed on.',effect:'Such hairs take up a pull a little too early. A loc has 0 to 25 of them.',evidence:'assumption'},
 {id:'hold-late',where:'Hold.take',what:'How much less a hair holds after a part of it has slid out counts from the next balance on.',why:'A pull that falls while the hair gets longer would make the search for the balance jump.',effect:'In a fast pull such a hair holds up to a fifth too much for a thirtieth of a second.',evidence:'derived'},
 {id:'hold-speed',where:'Hold',what:'A hair slides at the same pull whether it is drawn out slowly or fast.',why:'The pulls that were solved were slow, 20 mm/s and less.',effect:'A sudden tug may find a firmer hold than here.',evidence:'assumption'},
 {id:'hold-picture',where:'Hold',what:'The drawn hair does not get longer when it slides out of the loc, and a hair that has slid out altogether is still drawn in it.',why:'The drawing knows the hairs of a loc only as they lie at rest.',effect:'The picture shows root hairs a few millimetres shorter than they are after a hard pull.',evidence:'assumption'},
 {id:'hold-days',where:'Hold',what:'On every later day, when the hair gets other settings, and when everything is put back to its place at once, all hairs lie in their loc again as they have grown.',why:'The growth engine has no event for a hair that was drawn out a little.',effect:'The loosening by a hard pull lasts for the day on which it was made.',evidence:'assumption'}
]

/** How much of the curls is drawn straight by a pull that friction wears away along the hair.
 * @param {number} force - pull where the hair goes into the loc [N]
 * @param {number} opens - pull that takes half of the curl out of a hair [N]
 * @returns {number} the pull less what the curls hold back: near `force` for a strong pull, near 0 for a weak one [N]
 * @equation phi(F) = integral of T / (T + k) dT from 0 to F = F - k ln(1 + F / k); T = pull along the hair, k = `opens`
 * @source a curl under the pull T gives T / (T + k) of its length, and T falls evenly along the hair: `giveOf` in lab/hair/roots.js, fitted there to 93 single 4C hairs
 * @limits hold-even
 */
export const openedBy=(force,opens)=>force-opens*log1p(force/opens)

/** The holds of all root hairs of one loc, and how far each of them has let its hair out. */
export class Hold{
 /** Takes over what the growth engine knows about the hairs of a loc.
  * @param {object} options - one entry per hair in each list [see below]
  * @param {ArrayLike<number>} options.force - pull at which the hair starts to slide, Infinity with a knot [N]
  * @param {ArrayLike<number>} options.give - way that the hair gives until then [mm]
  * @param {ArrayLike<number>} options.hidden - hair that lies in the loc beyond the place where it is held [mm]
  * @param {number} options.opens - pull that takes half of the curl out of a hair [N]
  * @returns {Hold} holds that nothing has pulled at yet
  * @equation scale = give / phi(force); pull per mm of hair = force / hidden
  * @source `rootHairs` in lab/hair/root-hairs.js
  * @limits hold-even, hold-knot, hold-speed
  */
 constructor({force,give,hidden,opens}){
  const n=force.length
  this.count=n;this.opens=opens
  /** Pull at which each hair slides today, less than at first when a part of it is out [N]. */
  this.bound=Float64Array.from(force)
  this.scale=Float64Array.from(force,(f,i)=>f>0&&f<Infinity&&give[i]>0?give[i]/openedBy(f,opens):0)
  this.drag=Float64Array.from(force,(f,i)=>f>0&&f<Infinity&&hidden[i]>0?f/hidden[i]:0)
  this.hidden=Float64Array.from(hidden)
  /** Largest pull so far [N], and hair that has slid out [mm]. */
  this.most=new Float64Array(n);this.slid=new Float64Array(n)
  /** What the loc had let out of each hair in the resting pose, under its own weight [mm]. */
  this.first=new Float64Array(n)
 }
 /** How far a hair has been drawn out of its loc since rest.
  * @param {number} i - number of the hair [none]
  * @returns {number} length [mm]
  * @equation loosened - loosened at rest
  * @source this file
  * @limits hold-plastic
  */
 out(i){return this.loosened(i)-this.first[i]}
 /** Way that the curls inside the loc give under a pull that is the largest so far.
  * @param {number} i - number of the hair [none]
  * @param {number} force - pull where it goes into the loc [N]
  * @returns {number} way [mm]
  * @equation scale x phi(F)
  * @source `giveOf` in lab/hair/roots.js
  * @limits hold-even, hold-plastic
  */
 given(i,force){return this.scale[i]*openedBy(force,this.opens)}
 /** How fast that way grows with the pull.
  * @param {number} i - number of the hair [none]
  * @param {number} force - pull [N]
  * @returns {number} slope [mm/N]
  * @equation scale x F / (F + k)
  * @source derivative of `given`
  * @limits none
  */
 softness(i,force){return this.scale[i]*force/(force+this.opens)}
 /** How much longer a hair between skin and loc is than it was when nothing had pulled at it.
  * @param {number} i - number of the hair [none]
  * @returns {number} length [mm]
  * @equation scale x phi(largest pull so far) + slid
  * @source this file
  * @limits hold-plastic
  */
 loosened(i){return this.given(i,this.most[i])+this.slid[i]}
 /** Notes that a hair was pulled harder than ever before, without sliding.
  * @param {number} i - number of the hair [none]
  * @param {number} force - the pull [N]
  * @returns {undefined} raises `most`
  * @equation none, bookkeeping
  * @source this file
  * @limits hold-plastic
  */
 take(i,force){this.most[i]=max(this.most[i],min(force,this.bound[i]))} // not a limit: the largest pull so far is meant, and a hair slides before it bears more than its bound
 /** Lets a hair slide until what is still inside fits the way it was drawn.
  * @param {number} i - number of the hair [none]
  * @param {number} way - way by which the hold has let the hair out altogether [mm]
  * @returns {undefined} raises `slid`, lowers `bound` and `most`
  * @equation slid + scale x phi(F) = way with F = drag x (hidden - slid), by Newton's method; the left side rises with slid by 1 - scale x drag x F / (F + k), which lies between 0 and 1
  * @source `slidesOn` in lab/hair/roots.js: the force falls with the length that is still inside
  * @limits hold-even, hold-late
  */
 slide(i,way){
  const {drag,hidden,slid,bound,most}=this,long=hidden[i]
  let out=slid[i]
  for(let k=0;k<30;k++){
   const force=drag[i]*(long-out),miss=way-out-this.given(i,force)
   const step=miss/(1-drag[i]*this.softness(i,force)),next=min(long,max(slid[i],out+step)) // not a limit: a hair slides out of the loc, and not further than it is long
   const done=abs(next-out)<=1e-12*long
   out=next
   if(done)break
  }
  slid[i]=out;bound[i]=drag[i]*(long-out);most[i]=bound[i]
 }
 /** Copy of everything that can change.
  * @returns {object} {most, slid} [N, mm]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 snapshot(){return {most:this.most.slice(),slid:this.slid.slice()}}
 /** Goes back to a copy.
  * @param {object} saved - result of `snapshot` [N, mm]
  * @param {Float64Array} saved.most - largest pull so far, one per hair [N]
  * @param {Float64Array} saved.slid - length that slid out, one per hair [mm]
  * @returns {undefined} nothing
  * @equation bound = drag x (hidden - slid) for hairs that have slid
  * @source this file
  * @limits none
  */
 restore({most,slid}){
  for(let i=0;i<this.count;i++){
   if(slid[i]!==this.slid[i])this.bound[i]=this.drag[i]*(this.hidden[i]-slid[i])
   this.most[i]=most[i];this.slid[i]=slid[i]
  }
 }
}
