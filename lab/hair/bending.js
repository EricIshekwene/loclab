// What a loc weighs and how stiff it is, place by place, for whoever moves it (the rods of lab/scalp, a tool, the card of the loc).
// Both follow from the hairs that lie there. Neither is a number of the loc as a whole, and no slider of a loc goes into them.
const {PI,min}=Math

/** Weight of hair [g/mm3]. @source 1.30 to 1.32 g/cm3 (07-W15) */
export const hairGrams=1.3e-3
/** Dry weight of piece i of a loc [g]: its hair, what products and hard water have left on it, and the beads that hang there.
 * @limits lint is left out: about two specks a year on each cm of a loc (`lint` in wear.js) are far below a hundredth of its weight. Water comes on top, see `wet` in wear.js
 */
export const gramsAt=(loc,i)=>hairGrams*(loc.volume[i]*(1+loc.residue[i])+loc.hung[i])
/** Dry weight of a whole loc [g]. */
export const gramsOf=loc=>{let sum=0;for(let i=0;i<loc.size;i++)sum+=gramsAt(loc,i);return sum}

/** Stiffness of a loc against bending.
 * `loose` = hairs that slide on each other: each bends for itself, as the spring that it is. `felt` = hairs that hold each other: then the cut bends as one body of felt, whose own modulus is `felt` x E x packing^3.
 * @source springs: geometry and beam theory (Timoshenko). Yarns bend about as their single fibres do (.12 to .15 of the sum for wool yarn, 10-body BOD-035), so sliding hairs are the rule where nothing is felted. That a wad of fibres gets stiffer with the cube of its packing: van Wyk 1946 (04-FEL-025).
 *  How stiff a felted loc is was never measured. The pressure in such a wad is K E packing^3, so its modulus is 3 K E packing^3. Needled mats of polypropylene gave K = .0012 for fibres of 7.6 dtex to .0051 for 25.5 dtex (Alirezazadeh, Zarrebini and Ghane 2018, Indian Journal of Fibre & Textile Research 43, 31-35, https://core.ac.uk/download/297994214.pdf). So `felt` = 3 K lies between .0035 and .0153 there. That hair does the same is an assumption; it is coarser than all of them
 */
export const felt=.01
/** How stiff a hair in a coil is against the same hair stretched out, when the line on which it goes round is bent: 1 for a straight hair.
 * @param {number} c - hair per mm of its line, 1 or more @param {number} [twisting] - twisting against bending stiffness of the hair, .74 for hair of this flat shape
 * @equation 1/B = c/2 (cos^2/GJ + 1/EI + sin^2/EI), sin = 1/c: the mean of the energy over one turn
 */
export const springOf=(c,twisting=.74)=>{const s=1/(c>1?c*c:1);return 2/((c>1?c:1)*((1-s)/twisting+1+s))}
/** Bending stiffness of a loc at one place, dry [N mm2].
 * @param {object} o
 * @param {number} o.hairs - in the cut @param {number} o.contour - hair per mm of loc @param {number} o.packing - part of the cut that is hair @param {number} o.wide - width [mm] @param {number} o.holds - holds on a hair [per mm of hair] @param {number} o.holdsHalf - holds at which half of the felt is there: `packHold` in laws.js [per mm of hair]
 * @param {number} o.bend - bending stiffness of one hair [N mm2] @param {number} o.modulus - of hair [N/mm2] @param {number} [o.body] - equally thick locs that are one body here: this one is a part of a cut so many times as large
 * @equation B = hairs bend spring(contour) + felt modulus packing^3 body (pi R^4 / 4) holds^2 / (holds^2 + holdsHalf^2)
 * @limits small bends; a loc that is bent hard lets its hairs slide and gets softer. Hairs are taken as evenly spread over the cut
 */
export const bendingAt=({hairs,contour,packing,wide,holds,holdsHalf,bend,modulus,body=1})=>{
 const h=holds*holds,R=wide/2,p=min(1,packing);return hairs*bend*springOf(contour)+felt*modulus*p*p*p*body*PI/4*R*R*R*R*h/(h+holdsHalf*holdsHalf)
}
