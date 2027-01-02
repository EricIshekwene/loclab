// Every number the scalp uses, and where it comes from. One entry per number:
// what it means, how sure it is, who it was measured on, how much it varies
// and a page a reader can open. Three words say how sure a number is:
//  measured    someone measured this quantity (the people and place are in `who`)
//  derived     computed from measurements, the note says how
//  assumption  chosen by the builders, because nobody measured it
// Numbers describe force, movement, slip, snapping and pull-out. They say
// nothing about what is good or bad for a person.
import {uniform} from '../cycles.js'

/** Panels of the interface, in reading order, with one plain sentence each.
 * @returns {object} title of the group: sentence for the reader [none]
 * @equation none, bookkeeping
 * @source none, wording of this project
 * @limits none
 */
export const groups={
 'Layers':'How thick the scalp is.',
 'Skin stretch':'How the skin resists being pulled along its surface.',
 'Lift and press':'How the scalp gives when lifted, pressed or dragged.',
 'Slide over the skull':'How the whole scalp glides on the bone.',
 'Settling over time':'How the scalp eases under a steady pull. Also how it comes back afterwards.',
 'How hairs leave the skin':'Direction, angle and grouping of hairs at the skin.',
 'Shape of the root':'How deep roots sit and how much they bend.',
 'Resting hairs':'How many hairs are not growing now.',
 'Root hold':'How firmly the scalp holds a hair. Also how far a hair slides before it comes out.',
 'Hair strength':'When a hair snaps.',
 'Hair size and curl':'Thickness, curl and wetness of the hairs.',
 'The loc itself':'How a pulled loc stretches, bends and rubs.',
 'Hand and tools':'What a hand, finger or blade can do.',
 'Skin look':'Colour, shine and pores. These change the picture only, never a force.',
 'Fixed numbers':'Numbers inside the laws. They have a source too, but no slider.'
}

/** A bell curve around the default.
 * @param {number} sd - standard deviation [unit of the setting]
 * @param {string} text - where this width comes from, for the reader [none]
 * @returns {object} shape, sd and text of a spread [unit of the setting]
 * @equation density ~ exp(-(x - value)^2 / (2 sd^2))
 * @source the shape is an assumption of this project; `text` says where the width comes from
 * @limits evidence-truncate, evidence-spreads
 */
const normal=(sd,text)=>({shape:'normal',sd,text})

/** A bell curve of the logarithm, for numbers that vary by a factor and cannot be negative.
 * @param {number} sigma - standard deviation of the natural logarithm [none]
 * @param {string} text - where this width comes from, for the reader [none]
 * @returns {object} shape, sigma and text of a spread [none]
 * @equation density of ln(x) ~ exp(-ln(x / value)^2 / (2 sigma^2))
 * @source the shape is an assumption of this project; `text` says where the width comes from
 * @limits evidence-truncate, evidence-spreads
 */
const lognormal=(sigma,text)=>({shape:'lognormal',sigma,text})

/** Every value between two ends is equally likely.
 * @param {number} low - lower end [unit of the setting]
 * @param {number} high - upper end [unit of the setting]
 * @param {string} text - where the ends come from, for the reader [none]
 * @returns {object} shape, low, high and text of a spread [unit of the setting]
 * @equation density = 1 / (high - low)
 * @source used where only two ends are known, an assumption of this project
 * @limits evidence-spreads
 */
const even=(low,high,text)=>({shape:'uniform',low,high,text})

/** Every factor between two ends is equally likely, for numbers known only within a factor.
 * @param {number} low - lower end, above 0 [unit of the setting]
 * @param {number} high - upper end [unit of the setting]
 * @param {string} text - where the ends come from, for the reader [none]
 * @returns {object} shape, low, high and text of a spread [unit of the setting]
 * @equation density = 1 / (x ln(high / low))
 * @source used where only two far ends are known, an assumption of this project
 * @limits evidence-spreads
 */
const evenLog=(low,high,text)=>({shape:'loguniform',low,high,text})

/** Settings a person can move, lock and randomize. `rows` names the rows of the research tables behind a number.
 * Who, source and url come from the first of these rows unless an entry names its own, see `cite`.
 * @returns {object} key: {group, title, unit, value, min, max, step, kind, spread, rows, note, who} [unit named in each entry]
 * @equation none, bookkeeping; how a derived number was computed is in its note
 * @source the rows of each entry, listed in `references`
 * @limits evidence-range, evidence-spreads and one entry in `limits` for every group of doubtful numbers
 */
const settings={
 // Layers
 scalpThickness:{group:'Layers',title:'Scalp thickness',unit:'x',value:1,min:.6,max:1.4,step:.01,kind:'derived',
  spread:normal(.2,'SD 0.20 between people (1.14 of 5.76 mm, measured at the crown, used everywhere)'),
  rows:['01-L045','01-L009','01-L042','01-L043'],
  note:'Makes the whole scalp thicker or thinner. Multiplies the soft tissue of every region in the layer table. The fat takes the difference, because the measured spread sits under the skin. Old age reaches about 0.6.'},
 // Skin stretch
 skinTension:{group:'Skin stretch',title:'Skin stretch stiffness',unit:'N/mm',value:.0166,min:.012,max:.028,step:.0002,kind:'derived',
  spread:even(.012,.028,'0.012 to 0.028, for a loaded width of 120 down to 50 mm (the width was not published)'),
  rows:['02-C08','02-F03'],
  note:'How hard the skin is to stretch. It is the number A in the skin law, fitted to the pull curve of one cut and freed scalp edge, with a guessed width of 85 mm and length of 150 mm. So it is known within a factor of about 2.'},
 skinLock:{group:'Skin stretch',title:'How sharply stretched skin locks',unit:'none',value:13.9,min:8,max:20,step:.1,kind:'derived',
  spread:normal(2,'SD 2, an assumption: the fit gives one value and no spread'),
  rows:['02-C08','02-F03'],
  note:'How suddenly stretched skin stops giving way. The skin is soft up to about 25 % stretch and nearly stops at 32 %. It is the number B in the skin law, from the same fit as A. That fit starts from skin that already holds a stretch of about 1.09.'},
 skinStretch:{group:'Skin stretch',title:'Stretch of the skin at rest',unit:'ratio',value:1.05,min:1,max:1.1,step:.005,kind:'derived',
  spread:even(1.02,1.08,'1.02 to 1.08, an assumption; one study of ten men printed 1.05 and 1.10 for two directions'),
  rows:['02-F20','02-F21','02-P01'],
  note:'How tight the skin already is at rest. 1 means slack skin. The study printed 1.05 and 1.10 for the two directions of the skin; the lower one is used for both here. It gives a resting tension of 0.009 N/mm (the one estimate is 0.02, between 0.005 and 0.1), and a light pull on a small spot lifts it 0.35 mm in 10 s (0.37 measured at age 20). A pulled scalp edge still travels about 5 mm too far.'},
 skinShear:{group:'Skin stretch',title:'Skin shear stiffness',unit:'N/mm',value:.003,min:.0015,max:.0046,step:.0001,kind:'assumption',
  spread:even(.002,.004,'0.002 to 0.004, from 1 to 3 kPa through the skin'),
  who:'nobody. Tuned to the lift of forehead skin in 84 women and to 35 hairs in thawed human skin',
  rows:['02-P01','05-54'],
  note:'How far a pull spreads to skin beside it. It is the number S in the skin law, 2 kPa across the thickness times 1.53 mm of dermis. The 2 kPa are tuned, not measured.'},
 // Lift and press
 skinSoftness:{group:'Lift and press',title:'Firmness of the scalp',unit:'kPa',value:8.6,min:5,max:30,step:.1,kind:'derived',
  spread:lognormal(.36,'factor 1.4 up or down between people, from the 95 % range of lift in young women'),
  rows:['02-S01','02-P01'],
  note:'How hard the scalp is to lift or press. A higher number is a firmer scalp. It is the number E in the lift law, for the first millimetre. Read on foreheads as one even block, which already holds the stretch of the skin; here the skin comes on top.'},
 liftLock:{group:'Lift and press',title:'How fast a lifted scalp stiffens',unit:'none',value:4,min:1,max:12,step:.25,kind:'assumption',
  spread:evenLog(1,12,'1 to 12, an assumption'),
  who:'nobody: how high a scalp rises when a loc is pulled was never measured. Nearest: strong suction on the foreheads of 2 volunteers',
  rows:['02-P05','02-C18'],
  note:'How soon a lifted scalp stops giving way. 1 lets the scalp rise high, 12 stops it early. It is the number c3 in the lift law. Even the strongest suction test cannot tell 1 from 12.'},
 pressStiffness:{group:'Lift and press',title:'Firmness under a fingertip',unit:'x',value:1,min:.5,max:2,step:.05,kind:'assumption',
  spread:evenLog(.5,2,'half to double between people, an assumption'),
  who:'nobody: the spread between people is a choice. The table it multiplies comes from Chinese adults, mean age 33',
  rows:['09-D16','09-D04'],
  note:'How hard the scalp is to press in. Multiplies the pressing stiffness of every region (see the region table). The table itself is known within a factor of about 2.'},
 fatShear:{group:'Lift and press',title:'Sideways stiffness of the fat',unit:'kPa',value:2,min:.75,max:7.5,step:.05,kind:'assumption',
  spread:evenLog(.75,7.5,'0.75 (living buttock) to 7.5 (pig fat)'),
  who:'nobody on a scalp. Nearest: buttock of 10 women (0.75 kPa) and pig fat (7.5 kPa)',
  rows:['02-S23','02-S24'],
  note:'How firmly the fat holds the skin sideways. It ties the skin to the sheet below the fat. 2 was picked between two readings of tiny fast vibrations; a slow drag may meet less.'},
 // Slide over the skull
 slideFree:{group:'Slide over the skull',title:'Free slide each way',unit:'mm',value:6,min:2,max:10,step:.1,kind:'derived',
  spread:normal(1.8,'SD 1.8 mm between men, 1.2 between women'),
  who:'202 living adults, hair transplant patients in Seoul, back of the head',
  rows:['01-L122','01-L123','01-L124'],
  note:'How far the scalp slides freely each way. Half of the measured 11 to 12 mm. The papers do not say that they read from end to end, so halving is a guess. Used for every region that slides, although only the back of the head was measured.'},
 slideResistance:{group:'Slide over the skull',title:'Resistance during the free slide',unit:'N/mm',value:.15,min:.05,max:.3,step:.01,kind:'assumption',
  spread:even(.1,.2,'0.1 to 0.2 N/mm, an assumption'),
  who:'nobody as a spring. Nearest: friction between scalp and skull on 5 cadaver heads aged 73 to 86, top of the head',
  rows:['02-G03','02-G01'],
  note:'How hard it is to slide the scalp. Counted as the sideways force at the crown per millimetre of slide. The study measured friction: 0.06 times the pressing force, the same all along the slide. A weak spring was chosen instead, so the scalp drifts back to the middle.'},
 slideLock:{group:'Slide over the skull',title:'How hard the slide stops',unit:'N/mm2',value:1,min:.2,max:3,step:.05,kind:'assumption',
  spread:evenLog(.5,2,'half to double, an assumption'),
  who:'nobody for an intact scalp. Nearest: 10 living patients, cut scalp edge',
  rows:['02-F01','02-G01'],
  note:'How suddenly the scalp stops sliding. Extra force at the crown = this number x (slide - free slide) squared. With 1, 2.5 N gives 7.2 mm and 10 N gives 8.9 mm. There is no reading below 5 N; at 10 N a cut edge had moved 10 mm.'},
 scalpMass:{group:'Slide over the skull',title:'Weight of the sliding scalp',unit:'kg',value:.28,min:.15,max:.45,step:.01,kind:'derived',
  spread:normal(.055,'SD 0.055 kg, from the spread of thickness'),
  who:'area of 25 adults in India, thickness of 30 adults in China, density of body tissue',
  rows:['04-T01','01-L045','01-L155','01-L156'],
  note:'How heavy the part that slides is. Worked out from 492 cm2 of haired scalp x 5.7 mm x about 1,000 kg/m3. It does not follow the thickness setting by itself.'},
 slideDamping:{group:'Slide over the skull',title:'Damping of the slide',unit:'ratio',value:.6,min:.2,max:1.5,step:.05,kind:'assumption',
  spread:even(.3,1,'0.3 to 1, an assumption'),
  who:'nobody: the swing of a scalp on the skull was never recorded. Nearest: slow back and forth pushes on 5 cadaver heads',
  rows:['02-G01'],
  note:'How quickly the scalp stops swinging. 1 means it comes to rest without swinging, 0.6 lets it swing once.'},
 // Settling over time
 relaxFastShare:{group:'Settling over time',title:'Share of the force that eases within seconds',unit:'share',value:.48,min:.2,max:.6,step:.01,kind:'assumption',
  spread:normal(.05,'SD 0.05, an assumption'),
  who:'nobody as a number of its own. Nearest: rebound of forehead skin after a light press, 443 women aged 20 to 70',
  rows:['02-V07','02-V17','02-V18'],
  note:'How much a steady pull eases in seconds. Chosen together with the time below so that skin pressed for 10 s comes back 80 % within 6 s, as at age 20 (65 % at age 70). 0.55 with 2.6 s fits that as well. Forehead skin under suction then grows by 11 % in 10 s (measured 10) and goes back by 48 % in 3 s (38).'},
 relaxFastTime:{group:'Settling over time',title:'Time of the fast part',unit:'s',value:4,min:1,max:10,step:.1,kind:'assumption',
  spread:normal(.8,'SD 0.8 s, an assumption'),
  who:'nobody as a number of its own. Nearest: rebound of forehead skin after a light press, 443 women aged 20 to 70',
  rows:['02-V07','02-V17','02-V18'],
  note:'How many seconds that quick easing takes. It belongs to the share above, because only the pair was fitted.'},
 relaxSlowShare:{group:'Settling over time',title:'Share of a movement to which skin at rest creeps',unit:'share',value:.47,min:.2,max:.7,step:.01,kind:'derived',
  spread:normal(.05,'SD 0.05, an assumption'),
  rows:['02-V03','02-V01','02-V02'],
  note:'How much stretched skin gives in over minutes. From scalp wounds that were held closed for 5 and 30 minutes: a minute later the gap was 30 and 42 % smaller, this law gives 28 and 42. They closed with 56 and 35 % of the first force, this law gives 55 and 40.'},
 relaxSlowTime:{group:'Settling over time',title:'Time of the slow part',unit:'s',value:270,min:60,max:900,step:5,kind:'measured',
  spread:lognormal(.3,'factor 1.35 up or down, an assumption: the study gives no spread'),
  rows:['02-V02','02-V01'],
  note:'How long that slow giving in takes. Printed as 267 s, for pulls above about 5 N. The model uses it at any force.'},
 // How hairs leave the skin
 exitBlend:{group:'How hairs leave the skin',title:'Steepness of coiled hair at the skin',unit:'share',value:.75,min:0,max:1,step:.05,kind:'assumption',
  spread:even(.5,1,'0.5 to 1, an assumption: the published reports disagree, and photographs of coiled roots lie in the steeper half'),
  who:'32 scalps from southern Africa showed right angles or nearly so; a biopsy study known only as quoted says acute',
  rows:['04-A01','04-A02','04-A05'],
  note:'How steeply coiled hair leaves the skin. 0 uses the angles of straighter hair by region. 1 makes every hair leave straight up. 0.75 comes closest to photographs of 13 coiled roots (middle 77 degrees): it gives a middle of 74 over the whole head. 0.5 would give 60.'},
 exitScatter:{group:'How hairs leave the skin',title:'Scatter of the exit angle',unit:'deg',value:8,min:0,max:20,step:.5,kind:'assumption',
  spread:even(5,11,'5 to 11 degrees, an assumption'),
  who:'nobody by the degree on a coiled scalp. Nearest: 14 traced roots of tightly coiled scalps (7 degrees inside one patch, 10 between roots), 30 hairs at the back of the head and belly hair of straighter kinds (5 to 6)',
  rows:['03-P15','04-A06','04-N02'],
  note:'How much that angle differs between neighbouring hairs. Counted as a standard deviation. 8 lies between the two readings on coiled roots. Strongly bent roots leave flatter on top of this.'},
 directionScatter:{group:'How hairs leave the skin',title:'Scatter of the hair direction',unit:'deg',value:25,min:0,max:60,step:1,kind:'assumption',
  spread:even(5,40,'5 to 40 degrees, an assumption'),
  who:'nobody in degrees: surgeons describe neighbouring coily hairs as pointing different ways',
  rows:['04-N01','04-R12','04-R13'],
  note:'How much the direction differs from hair to hair. Counted as a standard deviation around the flow of the region. The nape uses 0.4 times this number, because surgeons see more order there.'},
 unitDensity:{group:'How hairs leave the skin',title:'Hair groups',unit:'per cm2',value:78,min:50,max:110,step:1,kind:'measured',
  spread:normal(9,'60 to 95 between studies'),
  who:'Indian men (78), Egyptian women (70 to 82), Boston adults (81 to 94). For people of African descent only surgeons give a number: 60 (50 to 70)',
  rows:['04-U38','04-U01','04-U13','04-U29'],
  note:'How many groups of hairs each square centimetre has. Pores stand in small groups of 1 to 5 hairs. No study counted them by region in people of African descent; 60 is the setting for the surgeons\' number.'},
 // Shape of the root
 bulbDepth:{group:'Shape of the root',title:'Depth of growing roots',unit:'mm',value:2.65,min:2,max:4.5,step:.05,kind:'derived',
  spread:even(2.3,3.1,'2 to 3 mm in the text of 1904, for two men'),
  who:'fixed scalp of people with tightly coiled hair: 14 follicles traced from photographs (1991) and two men (1904)',
  rows:['03-P20','03-D31','03-P28','03-M05'],
  note:'How deep growing roots sit in the skin. The photographs carry no scale: a hair was taken to be 72 um wide. The text of 1904 says 2 to 3 mm. Dried tissue shrinks, so living roots may sit deeper. Straight hair reaches 3.5 to 4.9 mm.'},
 bulbDepthSpread:{group:'Shape of the root',title:'Spread of the depth',unit:'mm',value:.36,min:0,max:.8,step:.02,kind:'assumption',
  spread:even(.24,.48,'0.24 to 0.48 mm, an assumption'),
  rows:['03-P20'],
  note:'How much the depth differs from hair to hair. Counted as a standard deviation. Read from 14 follicles in photographs without a scale, so it rests on an assumed hair width.'},
 follicleTurn:{group:'Shape of the root',title:'Bend of the root',unit:'x',value:1,min:0,max:1.5,step:.05,kind:'derived',
  spread:even(.8,1.4,'0.8 to 1.4, an assumption; type 4C grafts lying free turned more'),
  rows:['03-P16','03-P25','03-P08','03-S39'],
  note:'How strongly the roots curve below the skin. Multiplies the turns read from 14 photographed follicles: half of them turn 49 to 114 degrees, the middle one 76. The angles were read from the pictures by the builders. 0 makes straight roots.'},
 bulbHook:{group:'Shape of the root',title:'Hook at the bulb',unit:'x',value:1,min:0,max:1.5,step:.05,kind:'derived',
  spread:even(.6,1.4,'0.6 to 1.4, an assumption'),
  rows:['03-P17','03-P26'],
  note:'How far the root\'s lower end turns back. Multiplies the backward hook read from 21 photographed bulbs: half of them turn back 18 to 61 degrees, the middle one 45. The angles were read from the pictures by the builders.'},
 // Resting hairs
 restingShare:{group:'Resting hairs',title:'Resting hairs',unit:'%',value:18,min:2,max:46,step:1,kind:'measured',
  spread:normal(9,'SD 9, range 2 to 46 % between people'),
  rows:['04-G01','05-33','04-G06'],
  note:'How many hairs are resting and not growing. Counted from pictures, so hairs that are ready to fall are inside. Biopsies of other groups find about 8 %. Used only when a case has no growth cycle of its own.'},
 readyShare:{group:'Resting hairs',title:'Hairs ready to fall',unit:'%',value:.8,min:0,max:4,step:.1,kind:'derived',
  spread:lognormal(.8,'0 to 3.7 % between studies'),
  rows:['05-80','05-30'],
  note:'How many hairs come out at a light touch. 0.44 hairs came out per pull of 50 to 60 hairs. Worked back from that test, so a pull test in the model only repeats it. Part of the resting hairs, not added to them.'},
 // Root hold
 holdGrowing:{group:'Root hold',title:'Hold of a growing root',unit:'N',value:.41,min:.1,max:.9,step:.01,kind:'derived',
  spread:lognormal(.2,'study means run from 0.11 to 0.85 N; factor 1.2 is an assumption for this group'),
  rows:['05-12','05-01','05-02'],
  note:'Pull at which a growing hair comes out. Middle value for a person. 12 Black African adults in the UK gave 39.9 gf for all hairs together; the split into growing and resting uses a ratio from India. Hairs that snapped were left out there, so the true hold is a little higher.'},
 holdResting:{group:'Root hold',title:'Hold of a resting root',unit:'N',value:.26,min:.05,max:.6,step:.01,kind:'derived',
  spread:lognormal(.2,'factor 1.2, an assumption'),
  rows:['05-02','05-12'],
  note:'Pull at which a resting hair comes out. 0.63 times a growing root, a ratio from only 25 resting hairs in India. On the chest both held alike, so anything up to the growing value is possible.'},
 holdPersonSpread:{group:'Root hold',title:'Hold: spread between people',unit:'SD of ln',value:.1,min:0,max:.3,step:.01,kind:'derived',
  spread:even(.05,.2,'0.05 to 0.2, an assumption'),
  rows:['05-12','05-15'],
  note:'How much the hold differs from person to person. One draw for the whole head. 0.10 means about 10 % up or down.'},
 holdHairSpread:{group:'Root hold',title:'Hold: spread between hairs',unit:'SD of ln',value:.2,min:0,max:.5,step:.01,kind:'derived',
  spread:even(.15,.3,'0.15 to 0.3; the Indian machine test implies up to 0.5'),
  rows:['05-15','05-42'],
  note:'How much the hold differs from hair to hair. One draw per hair. The hairs of one person varied by 25 %, growing and resting together.'},
 slipAt20mN:{group:'Root hold',title:'Hair travel at a 2 gram pull',unit:'mm',value:1.9,min:1.3,max:2.2,step:.05,kind:'measured',
  spread:normal(.17,'SD 0.17 mm between hairs'),
  who:'35 hairs in human scalp and face skin outside the body, frozen and thawed',
  rows:['05-55','05-54'],
  note:'How far a hair slides out under 2 grams. The only published pair of force and travel for a human root: 1.9 mm in the middle, 1.4 to 2.1. Hair and root moved together with the skin around them. So the height of the skin tent at that pull (0.36 mm) is taken off, and the rest is the way of the hair out of the skin.'},
 slipAtRelease:{group:'Root hold',title:'Hair travel when the root lets go',unit:'mm',value:2.5,min:2,max:4.8,step:.05,kind:'assumption',
  spread:even(2,3.1,'2.0 to 3.1 mm, an assumption'),
  who:'nobody on people. Nearest: hairs drawn out of pig skin, 4.8 mm for growing and 3.0 mm for resting ones',
  rows:['05-49','05-54'],
  note:'How far a hair slides before it comes out. For a growing root of the usual length (3.4 mm); three quarters of its length is a guess. Shorter and longer roots give in proportion, a resting one about 0.9 mm.'},
 // Hair strength
 breakNormal:{group:'Hair strength',title:'Snapping force of sound hairs',unit:'gf',value:80,min:30,max:110,step:1,kind:'derived',
  spread:even(62,98,'62 to 98 gf between people, an assumption: few hair sources were tested'),
  rows:['06-007','06-009','04-S01'],
  note:'Pull at which a hair without a flaw snaps. For a hair of 98 x 58 um: 176 MPa, at which the tightest curls snapped in 12 people, times its area. 1 gf = 9.81 mN. The one study that prints forces for type 4 hair has 65 gf at 40 % humidity but no hair size; about 85 x 49 um would fit. The force grows with the area when the hair size below is changed.'},
 breakNormalSpread:{group:'Hair strength',title:'Sound hairs: spread',unit:'gf',value:16,min:0,max:30,step:1,kind:'derived',
  spread:even(10,22,'10 to 22 gf, an assumption'),
  rows:['06-009'],note:'How much that pull differs from hair to hair. Counted as a standard deviation: 13 of 65 gf in the study, the same share of 80 gf here.'},
 breakWeak:{group:'Hair strength',title:'Snapping force of weak hairs',unit:'gf',value:52,min:15,max:80,step:1,kind:'derived',
  spread:even(40,63,'40 to 63 gf between people, an assumption'),
  rows:['06-010'],
  note:'Pull at which a hair with a flaw snaps. For a hair of 98 x 58 um. Type 4 hairs with a flaw snapped before 10 % stretch, right where a hair starts to flow (110 to 130 MPa); 115 MPa times the area gives 52 gf. The study printed 36 gf for its thinner hair.'},
 breakWeakSpread:{group:'Hair strength',title:'Weak hairs: spread',unit:'gf',value:12,min:0,max:20,step:1,kind:'derived',
  spread:even(7,17,'7 to 17 gf, an assumption'),
  rows:['06-010'],note:'How much that pull differs from hair to hair. Counted as a standard deviation: 8 of 36 gf in the study, the same share of 52 gf here.'},
 weakShare:{group:'Hair strength',title:'Weak hairs per 50 mm',unit:'share',value:.17,min:0,max:.5,step:.01,kind:'measured',
  spread:even(.1,.26,'0.10 to 0.26 between tests'),
  who:'type 4 hair from one source in South Africa, at least 50 hairs, at 40 % humidity',
  rows:['06-011','06-004','06-005'],
  note:'How many hairs have a weak place. Chance that a dry piece snaps before 10 % stretch, read from a bar chart: 17 % at 40 % humidity, 10 % at 60 %. The study does not print the length of its pieces; 50 mm is taken from an older test on one man, where 22 % snapped before 20 % stretch. That longer hairs hold more weak places is an assumption.'},
 hairModulus:{group:'Hair strength',title:'Stretch stiffness of the hair',unit:'GPa',value:2.7,min:2,max:4.6,step:.1,kind:'measured',
  spread:normal(.25,'class means 2.7 to 3.1; other labs up to 4.6'),
  rows:['06-006','06-001','06-100'],
  note:'How hard a hair is to stretch. Measured at 45 % humidity, on hairs without a flaw. 12 of the 241 people had the tightest curl. Wet hair has less than half of it. Also used for bending: in the one test of both on the same straight hairs they differed by 3 %.'},
 // Hair size and curl
 hairWide:{group:'Hair size and curl',title:'Hair width, long side',unit:'um',value:98,min:60,max:140,step:1,kind:'measured',
  spread:lognormal(.12,'SD 12 % between people, from the spread of hair area'),
  rows:['04-S01','04-S04'],
  note:'How wide a hair is at its widest. Coiled hair is oval. The two studies give 101 and 97. Snapping forces of the hair are set for 98 x 58 um and grow with the area. The Scalp view draws every hair with its own width. The hairs of locs are not drawn with it: there it counts for the forces, and for how stiffly the locs hang.'},
 hairThin:{group:'Hair size and curl',title:'Hair width, short side',unit:'um',value:58,min:35,max:90,step:1,kind:'measured',
  spread:lognormal(.12,'SD 12 % between people, from the spread of hair area'),
  rows:['04-S01','04-S04'],
  note:'How wide a hair is at its narrowest. The two studies give 58 and 62. It shows in the Scalp view. The hairs of locs are not drawn with it: there it counts for the forces, and for how stiffly the locs hang.'},
 hairSpread:{group:'Hair size and curl',title:'Spread of width between hairs',unit:'share',value:.15,min:0,max:.3,step:.01,kind:'derived',
  spread:even(.1,.2,'0.10 to 0.20, an assumption'),
  rows:['04-S01','04-S04'],
  note:'How much the width differs from hair to hair. Counted as a standard deviation: 15 % (14.6 of 100.7 between readings). The readings mix hairs with places along one hair. It shows in the Scalp view. On locs it counts for the forces.'},
 curlRadius:{group:'Hair size and curl',title:'Curl radius',unit:'mm',value:.93,min:.5,max:3,step:.01,kind:'derived',
  spread:even(.75,1.35,'0.93 for type 4C, 1.34 for 4B, 1.54 for 4A; one sample each'),
  rows:['06-146'],
  note:'How wide the coils of a hair are. Computed from the hair per turn and the pitch of natural 4C coils, read from flat photographs and taken as a regular spring. It counts for the forces of a pull and does not change the picture.'},
 wetness:{group:'Hair size and curl',title:'Wetness of the hair',unit:'share',value:0,min:0,max:1,step:.05,kind:'assumption',
  spread:even(0,1,'0 to 1: a condition of the day, not a trait'),
  who:'a choice, not a measurement. The wet end was measured on the hair of one man after an hour in water',
  rows:['06-003','06-011'],
  note:'How wet the hair is. 0 is hair in room air, 1 is soaked. In between the laws are mixed along a straight line. Wet locs are heavier and softer, so they hang lower. Their colour stays the same.'},
 // Hand and tools
 gripLimit:{group:'Hand and tools',title:'Grip of the fingertips',unit:'N',value:14.8,min:1,max:30,step:.1,kind:'measured',
  spread:normal(3.6,'SD 3.6 N, range 8 to 25 N between men'),
  who:'50 male students, about 22 years old, Malaysia: thumb and index fingertip on a pencil-shaped object',
  rows:['07-H20','07-H19'],
  note:'Pull at which the fingers begin to slip. Measured with an object that slipped out of the fingertips. Never measured on a loc. Thumb against the side of the finger holds about 2.4 times as much, a wrapped hand more. A gentle pull was 6.3 N.'},
 locPull:{group:'The loc itself',title:'Pull that stretches a loc by one percent',unit:'N',value:4,min:.5,max:40,step:.5,kind:'assumption',
  spread:evenLog(1.5,10,'1.5 to 10 N, an assumption'),
  who:'nobody: no loc was ever stretched in a test',
  rows:['07-W04'],
  note:'How hard a loc is to stretch. If all hairs of an 8 mm loc lay straight and side by side, one percent would take about 240 N. Matted hair slides and straightens first, so only about 2 percent of that is taken here. With 4 N, a pull of 10 N makes a loc 2.5 percent longer.'},
 locBend:{group:'The loc itself',title:'Stiffness of a loc against bending',unit:'ratio',value:2,min:1,max:100,step:.5,kind:'assumption',
  spread:evenLog(1,10,'1 to 10 times its loose hairs, an assumption'),
  who:'nobody: no loc was ever bent in a test',
  rows:['07-W04'],
  note:'How hard a loc is to bend. It says how much stiffer a loc 7 mm thick is than the same hairs side by side when they slide freely. Glued solid it would be some hundred times. What comes on top of the loose hairs is the felt between them. It grows faster with the thickness than they do, so a thinner loc gets less of it and a thicker one more. With 2, a loc 7 mm thick stands up by itself to about 10 cm and falls over when it is longer. A loc made of real hairs does not use this number: there it follows from how firmly the hairs hold each other.'},
 locFriction:{group:'The loc itself',title:'Friction of a loc on the scalp',unit:'ratio',value:.3,min:0,max:1,step:.05,kind:'assumption',
  spread:even(.2,.45,'0.2 to 0.45, an assumption'),
  who:'nobody for a loc. Nearest: helmet lining on the scalp of 5 cadaver heads',
  rows:['02-G04'],
  note:'How much a loc rubs on the scalp. Counted as sideways force over pressing force where a pulled loc bends round the head. The helmet lining gave 0.29. A loc also rubs on other hair, which was not measured.'},
 locHold:{group:'The loc itself',title:'Hair length that a loc holds fast',unit:'mm',value:26,min:5,max:120,step:1,kind:'assumption',
  spread:evenLog(14,47,'14 to 47 mm: every coil turn counts, friction 0.5 to 0.15'),
  who:'nobody: no hair was ever pulled out of a loc in a test. Fibres in a yarn lock when friction times all turns reaches about 7 (a calculation)',
  rows:['07-L01','06-146'],
  note:'Length inside the loc beyond which hairs snap. A hair with less than this inside the loc slides out, one with more snaps. Seven divided by the friction gives the turns, 6.3 mm of 4C hair the length of a turn. Only turns round other hairs count, so in truth it may be longer.'},
 padWidth:{group:'Hand and tools',title:'Width of the fingertip',unit:'mm',value:16,min:3,max:40,step:.5,kind:'derived',
  spread:even(12,20,'12 to 20 mm, an assumption'),
  rows:['09-F27'],
  note:'How wide the fingertip is that presses. Circle with the contact area of an index finger on a flat plate, 4 people: 16.5 mm at 1 N, 19 at 5 N, 21 at 15 N. So 16 is a light touch.'},
 skinFrictionStart:{group:'Hand and tools',title:'Finger grip on the scalp, at rest',unit:'ratio',value:.5,min:.1,max:1.2,step:.05,kind:'assumption',
  spread:even(.3,1,'0.3 to 1.0, an assumption'),
  who:'nobody on a scalp. Placed between skin on smooth materials and a haired head on foam',
  rows:['09-D32','09-F44'],
  note:'How firmly a still finger grips the scalp. Counted as sideways force over pressing force before the finger slips.'},
 skinFriction:{group:'Hand and tools',title:'Finger grip on the scalp, sliding',unit:'ratio',value:.4,min:.1,max:1.2,step:.05,kind:'assumption',
  spread:even(.25,.8,'0.25 to 0.8, an assumption'),
  who:'nobody on a scalp. 0.85 times the value at rest, rounded. Nearest: hands and forearms on smooth materials, 0.36',
  rows:['09-D33','09-F45'],
  note:'How firmly a sliding finger grips the scalp. Never more than the value at rest.'},
 bladeEdge:{group:'Hand and tools',title:'Bluntness of the scissors',unit:'um',value:.5,min:.1,max:12,step:.1,kind:'measured',
  spread:evenLog(.4,10,'0.5 um is a normal finished edge, 10 um a blunt one'),
  who:'scissors edges measured in a cutting rig on human hair 75 to 85 um thick',
  rows:['06-134'],
  note:'How blunt the scissors are. Counted as the radius of the cutting edge, for scissors only: a razor tip is about 0.025 um and has its own number. Force on one hair = 48 mN + 1.8 mN x radius squared.'},
 // Skin look
 skinTone:{group:'Skin look',title:'Skin lightness',unit:'L*',value:30,min:15,max:60,step:.5,kind:'derived',
  spread:normal(9,'SD 8 to 12 between women'),
  who:'85 women with type 4 hair, USA and South Africa: 37, 27, 27 and 19 in four groups',
  rows:['08-C01','08-C02','08-C03','08-C04','08-K02'],
  note:'How light or dark the skin is. A higher number is lighter. 30 lies near the middle of the four group means. The hue comes from faces, necks and arms, because no scalp hue was published.'},
 skinToneSpread:{group:'Skin look',title:'Unevenness of the skin tone',unit:'L*',value:2.5,min:0,max:8,step:.1,kind:'assumption',
  spread:even(1,4,'1 to 4, an assumption'),
  who:'nobody: how much the colour varies within one scalp was not found',
  rows:['08-C01'],
  note:'How much the tone differs from place to place. Counted as a standard deviation of the lightness on one scalp.'},
 oil:{group:'Skin look',title:'Oil on the scalp',unit:'ug/cm2',value:60,min:0,max:180,step:1,kind:'measured',
  spread:normal(30,'means 35 to 85, oily scalps 145 to 163'),
  rows:['08-R16','08-R14','09-S08'],
  note:'How oily the scalp looks. The value is from two days after washing. No value was found for scalps with coily hair. Changes the shine only; its effect on friction is not modelled.'},
 flakes:{group:'Skin look',title:'Visible flakes',unit:'share',value:.2,min:0,max:1,step:.05,kind:'assumption',
  spread:even(0,.6,'0 to 0.6, an assumption'),
  who:'76 % of 85 women with type 4 hair had visible scales; how much of the skin they cover was not printed',
  rows:['08-C06'],
  note:'How many flakes lie on the scalp. 0 draws none, 1 draws a strongly scaly scalp.'},
 poreVisibility:{group:'Skin look',title:'Visibility of pores',unit:'share',value:.7,min:0,max:1,step:.05,kind:'assumption',
  spread:even(.4,1,'0.4 to 1, an assumption'),
  who:'openings 0.21 mm wide were measured on 6 African men; how dark they look by eye was not',
  rows:['03-W10','08-M07'],
  note:'How clearly the pores show. 1 draws every opening at its measured width and full contrast.'}
}

/** Writes one number inside a law in the form of a setting, without a slider.
 * @param {string} title - what the number means [none]
 * @param {string} unit - its unit, or none [none]
 * @param {number} value - the number the laws use [unit of the entry]
 * @param {number} min - lowest plausible value [unit of the entry]
 * @param {number} max - highest plausible value [unit of the entry]
 * @param {string} kind - measured, derived or assumption [none]
 * @param {string[]} rows - rows of the research tables [none]
 * @param {string} note - how it was found and what is doubtful [none]
 * @returns {object} entry with the fields of a setting, step null and a spread that is never drawn [unit of the entry]
 * @equation none, bookkeeping
 * @source rows of the entry
 * @limits none: min and max are shown to the reader, nothing is cut to them
 */
const fixed=(title,unit,value,min,max,kind,rows,note)=>({group:'Fixed numbers',title,unit,value,min,max,step:null,kind,
 spread:{shape:'none',text:'plausible range '+min+' to '+max+', not drawn'},rows,note})

/** Numbers inside the laws. No slider and no random draw, but a source all the same.
 * @returns {object} key: entry made by `fixed` [unit named in each entry]
 * @equation none, bookkeeping; how a derived number was computed is in its note
 * @source the rows of each entry, listed in `references`
 * @limits evidence-press, evidence-hair-count, evidence-borrowed
 */
const constants={
 // Pressing law, file 09
 pressMean:fixed('Pressing stiffness, mean of all regions','N',65,38,112,'derived',['09-D04'],
  'K in the pressing law. By region in pressTable. The six places at or under the hair give 70, so 65 is a little low. Force and dent at the onset of discomfort, divided by the thickness from CT of other people.'),
 pressSoftSlope:fixed('Pressing, soft first part','N/mm2',.012,.0065,.04,'derived',['09-D01'],'Force = this x tip width x dent.'),
 pressSoftShare:fixed('Pressing: soft share of the thickness','share',.1,0,.25,'assumption',['09-D02'],'The scalp stiffens after a tenth of its thickness. Chosen to fit two tests.'),
 pressExponent:fixed('Pressing: exponent of the stiff part','none',1.5,1,2,'assumption',['09-D03'],'Chosen to fit the plate test.'),
 pressWidthExponent:fixed('Pressing: exponent of the tip width','none',1.2,1.05,1.82,'derived',['09-D14'],'Force grows with width to the power 1.2. A bed of springs would give 2.'),
 // One hair, file 06
 coilFactor:fixed('Coil opening force factor','none',.6,.4,1.1,'derived',['06-016','06-147'],'Fc = 0.6 x bending stiffness x curvature squared. Fitted to water-set coils, checked on one natural 4a, 4b and 4c hair.'),
 coilExponent:fixed('Coil opening exponent','none',.8,.8,.8,'derived',['06-016','06-147'],'Same fit as the factor.'),
 coilRest:fixed('End distance over hair length at rest, 4C','ratio',.39,.35,.39,'derived',['06-146'],'Pitch over length of one coil turn. 4A 0.37, 4B 0.35.'),
 wetModulus:fixed('Stretch stiffness of soaked hair','GPa',1.2,1.15,1.3,'measured',['06-003'],'After an hour in water.'),
 yieldStress:fixed('Stress where a hair starts to flow','MPa',115,65,130,'measured',['06-010','06-148','06-055'],'Read from curves of type 4 hair (110 to 130) and natural coils (65 to 101).'),
 wetYieldShare:fixed('Wet over dry yield stress','ratio',.45,.36,.64,'derived',['06-020'],'Straight hair of one woman, a stand-in. It runs from 0.36 to 0.64 with the speed of the test.'),
 yieldSlope:fixed('Stiffness after yield','MPa',66,66,66,'assumption',['06-058'],'Straight line up to a stretch of 0.27.'),
 tailSlope:fixed('Stiffness near breaking','MPa',256,256,256,'assumption',['06-058'],'Straight line from a stretch of 0.27 to 0.45.'),
 breakStretch:fixed('Stretch at which a sound hair snaps','ratio',.45,.28,.55,'measured',['06-011','06-013'],'Sound type 4 hairs broke at 0.28 to 0.50.'),
 breakStress:fixed('Stress at which a sound hair snaps','MPa',176,173,206,'measured',['06-007'],'Tightest curl class, 12 people.'),
 weakShareDamp:fixed('Weak hairs per 50 mm in damp air','share',.02,0,.02,'measured',['06-011'],'At 80 % humidity, read from a figure; the length of the pieces is not given. Wet hair: almost none.'),
 twistSpacing:fixed('Distance between twists','mm',4,3,5,'measured',['06-056'],'That a hair snaps at one of its twists is likely, not shown.'),
 // Root, files 05 and 06
 slipLoad:fixed('Pull of the travel test','N',.0196,.0196,.0196,'measured',['05-54'],'A weight of 2 g.'),
 tentForce:fixed('Pull that raises a small tent of 0.75 mm','N',.0543,.03,.11,'derived',['02-P03','06-050','06-047','06-049'],'On forearms one hair needs about 0.1 N: F = 0.1 (lift / 0.75 mm)^1.4. Head skin gives way more easily: the same suction cup lifted it by 1 mm at 33 mbar on the head and at 60 on the forearm of the same 5 men. No hair was ever pulled on a scalp with force and lift written down.'),
 tentTravel:fixed('Height of that tent','mm',.75,.75,.75,'assumption',['06-050','06-047'],'See the pull above.'),
 tentExponent:fixed('Exponent of that tent','none',1.4,1.4,1.4,'assumption',['06-050','06-047'],'See the pull above.'),
 rootLength:fixed('Length of a usual growing root','mm',3.4,2.5,4.8,'derived',['03-P20','03-P16'],'The middle of the roots that this model draws from the depth and the bend above; 90 % of them lie between 2.5 and 4.8 mm. Sets how far a longer or shorter root gives.'),
 clubLength:fixed('Length of a resting root','mm',1.25,1.07,1.8,'assumption',['03-M03','03-D21'],'The part of a growing root above the depth where the club rests.'),
 holdShrinking:fixed('Hold of a shrinking root over a growing one','ratio',.87,.8,1,'measured',['05-40','05-38'],'Chest hair. The same study found that resting hairs hold as well as growing ones, unlike the ratio used here.'),
 holdReady:fixed('Largest hold of a hair that is ready to fall','N',.005,0,.005,'assumption',['05-28','05-79'],'No force was published. Set so that a pull test takes these hairs.'),
 regrowthDays:fixed('New hair visible after pull-out','days',129,112,139,'measured',['05-95','05-96'],'90 % of plucked crown follicles. Second-hand: the 1951 paper could not be opened, and its two numbers clash (group means up to 139 days).'),
 // Blades, file 06
 razorForce:fixed('Razor force on one hair','N',.052,.031,.073,'measured',['06-035'],'SD 0.010. A blade 1.6 times thicker needed 0.109.'),
 scissorForce:fixed('Scissor force on one hair, sharp','N',.048,.048,.216,'derived',['06-134'],'0.06 N at the finger rings times the lever 60 / 75 mm.'),
 scissorBluntness:fixed('Extra scissor force per squared edge radius','N/um2',.0018,.0018,.0018,'derived',['06-134'],'From 0.048 N at 0.5 um to 0.216 N at 9.7 um.'),
 bundleCutBase:fixed('Closing force of empty scissors','N',.3,.1,.39,'measured',['06-137'],'At the finger rings.'),
 bundleCutScale:fixed('Scissor force through 1 mm2 of hair','N',10,2,26,'assumption',['06-139'],'Nylon threads of 0.06 to 0.31 mm2, stretched about tenfold for a whole loc. For one thread the law gives 1.07 N where 0.3 was measured. No loc was ever cut in a test.'),
 bundleCutExponent:fixed('Exponent of the hair area in a cut','none',.74,0,1,'assumption',['06-139'],'Same nylon test.'),
 // Weight, file 07
 locDensity:fixed('Density of a loc','g/cm3',.23,.18,.28,'assumption',['07-W04'],'From the order chart of one seller. Nobody weighed locs.'),
 fibreDensity:fixed('Density of hair','g/cm3',1.32,1.3,1.32,'measured',['07-W15'],'Used by the source to turn weight into width.'),
 wetWeight:fixed('Wet weight over dry weight','ratio',2.5,1.8,5.8,'assumption',['07-W17','07-W11'],'The locs of one record holder: 4 pounds dry and at least 10 wet, by a report that does not say how they were weighed. Loose type 4 hair after combing holds 1.2 g of water per gram, which would be 2.2. A magazine gives 4 to 6 times for the same head.'),
 // Tissue weight, file 01
 skinDensity:fixed('Density of skin','kg/m3',1109,1100,1125,'measured',['01-L155'],'Body skin.'),
 fatDensity:fixed('Density of fat','kg/m3',911,812,961,'measured',['01-L156'],'Body fat.'),
 galeaDensity:fixed('Density of the galea and the bone lining','kg/m3',1142,1110,1174,'assumption',['01-L158'],'Tendon as a stand-in.'),
 looseDensity:fixed('Density of the loose layer','kg/m3',1027,961,1068,'assumption',['01-L157'],'General connective tissue as a stand-in.'),
 // Hair on hair, file 06
 hairFriction:fixed('Friction of dry hair on hair','none',.15,.11,.24,'measured',['06-080'],'Clean hair that slides with the scales. Against the scales it is higher.'),
 hairFrictionWet:fixed('Friction of wet hair on hair','none',.34,.15,.36,'measured',['06-080'],'Same test.'),
 // Layout, files 03 and 04
 hairDensity:fixed('Hairs on the scalp','per cm2',194,130,290,'assumption',['04-D01','04-T01'],
  'Set by the simulator, not by a study. 38 adults born in central or western Africa had 190, SD 40. Other groups of African descent had 139 to 190, about 155 in the middle, so sums over a root may be a quarter too high.'),
 growthRate:fixed('Growth of the hair','mm/day',.256,.15,.363,'measured',['04-G03'],'SD 0.044 between people.'),
 unitGap:fixed('Smallest distance between hair groups, times the root of the density','none',.81,.75,.9,'derived',['04-U23','04-U25'],'Distance = 0.81 / sqrt(groups per mm2): 0.92 mm at 78 per cm2. Chosen so that neighbours lie 1.0 to 1.4 mm apart.'),
 pairGapLow:fixed('Nearest hairs in a group','mm',.07,0,.2,'derived',['04-U26'],'One shaft width.'),
 pairGapHigh:fixed('Farthest neighbours in a group','mm',.2,.07,.29,'derived',['04-U26'],'Three shaft widths, the definition of a group in the source, with a shaft of 0.07 mm. With 98 um hair it would be 0.29.'),
 rowAcross:fixed('Groups set across the flow','share',.6,.49,.79,'measured',['04-U37'],'The others stand at random angles (assumption).'),
 singleZone:fixed('Front edge with single hairs','mm',10,0,10,'assumption',['04-U39'],'Practice of hairline surgeons, not a count.'),
 whorlBehind:fixed('Whorl behind the ear line','mm',62.5,15,110,'measured',['04-W09'],'952 Korean men.'),
 whorlClockwise:fixed('Clockwise whorls','share',.686,.686,.84,'measured',['04-W01','04-W06'],'500 Nigerians.'),
 whorlRadius:fixed('Reach of the whorl','mm',40,20,60,'assumption',['04-W01'],'Turns from circling at the centre to pointing outwards at this distance.'),
 hairlineLean:fixed('Lean of the front hairline to the wearer\'s right','deg',11,0,22,'derived',['04-R10'],'Half of the measured difference between sides, East Asian men.'),
 exitRuleBase:fixed('Exit angle of a straight root','deg',102,89,102,'derived',['03-M01'],'Exit angle = 102 - 0.39 x turn, a line through 13 roots.'),
 exitRuleSlope:fixed('Exit angle lost per degree of turn','ratio',.39,.27,.39,'derived',['03-M01'],'Same line, spread 10 degrees around it.'),
 clubDepth:fixed('Depth of a resting root','mm',1.2,1,1.7,'assumption',['03-M03','03-D21','03-D22'],'The club rests at the muscle. No picture of a resting coiled root exists.'),
 openingWidth:fixed('Width of a hair opening','mm',.214,.193,.235,'measured',['03-W10'],'6 African men, back of the head.')
}


/** Thickness of every layer and the free slide, for seven regions of the scalp.
 * status: M measured in that region, E copied from the region in `from`, T textbook value, S computed from the other layers,
 * A assumed in the literature, G guessed here between nearby readings. `kind` puts these into the three words, `how` says it in plain words.
 * @returns {object} region: layer: {mm, low, high, status, from, rows, kind, how} [mm]
 * @equation layers add up to `whole` within 0.02 mm; fat = whole - the other layers (S)
 * @source research file 01, table of recommended thickness, adults under 60
 * @limits evidence-layers: 18 of 77 cells were measured in their region, and no inner layer in people of African descent
 */
export const layerTable={
 frontalHairline:{
  whole:{mm:5,low:3,high:7,status:'G',rows:['01-L012','01-L015','01-L046','01-L007'],how:'picked between readings on the forehead (4.4 to 5.2 mm) and a border value for the hairline (5.5 mm)'},
  horn:{mm:.015,low:.01,high:.02,status:'A',rows:['01-L065','01-L066','01-L067']},
  epidermis:{mm:.085,low:.03,high:.094,status:'M',rows:['01-L064','01-L053']},
  dermis:{mm:1.53,low:1,high:2.2,status:'E',from:'vertex',rows:['01-L051','01-L054','01-L055']},
  fat:{mm:1.72,low:.7,high:3.7,status:'S',rows:['01-L012','01-L102']},
  galea:{mm:.5,low:.5,high:2,status:'T',rows:['01-L088','01-L089','01-L076']},
  loose:{mm:1,low:1,high:3,status:'T',rows:['01-L091','01-L092','01-L076']},
  lining:{mm:.15,low:.09,high:.21,status:'E',from:'occipital',rows:['01-L094','01-L095']},
  muscle:{mm:0,low:0,high:0,status:'T',rows:['01-L109']},
  skull:{mm:6.8,low:4.5,high:9,status:'M',rows:['01-L163','01-L166']},
  slide:{mm:6,low:4.2,high:7.9,status:'E',from:'occipital',rows:['01-L122','01-L123']}
 },
 midFrontal:{
  whole:{mm:5.5,low:2.8,high:8.1,status:'M',rows:['01-L036','01-L021','01-L020','01-L034','01-L008']},
  horn:{mm:.015,low:.01,high:.02,status:'A',rows:['01-L065','01-L066','01-L067']},
  epidermis:{mm:.062,low:.03,high:.094,status:'E',from:'vertex',rows:['01-L053','01-L069']},
  dermis:{mm:1.53,low:1,high:2.2,status:'E',from:'vertex',rows:['01-L051','01-L054','01-L055']},
  fat:{mm:2.24,low:.7,high:4.8,status:'S',rows:['01-L036','01-L102']},
  galea:{mm:.5,low:.5,high:2,status:'T',rows:['01-L088','01-L089','01-L076']},
  loose:{mm:1,low:1,high:3,status:'T',rows:['01-L091','01-L092','01-L076']},
  lining:{mm:.15,low:.09,high:.21,status:'E',from:'occipital',rows:['01-L094','01-L095']},
  muscle:{mm:0,low:0,high:0,status:'T',rows:['01-L109']},
  skull:{mm:7.1,low:6.3,high:8.5,status:'M',rows:['01-L167','01-L168']},
  slide:{mm:6,low:4.2,high:7.9,status:'E',from:'occipital',rows:['01-L122','01-L123']}
 },
 vertex:{
  whole:{mm:5.76,low:4,high:8,status:'M',rows:['01-L045','01-L006','01-L001','01-L009','01-L014','01-L018']},
  horn:{mm:.015,low:.01,high:.02,status:'A',rows:['01-L065','01-L066','01-L067']},
  epidermis:{mm:.062,low:.03,high:.094,status:'M',rows:['01-L053']},
  dermis:{mm:1.53,low:1,high:2.2,status:'M',rows:['01-L051','01-L054','01-L055']},
  fat:{mm:2.5,low:.7,high:4.7,status:'S',rows:['01-L052','01-L075','01-L081','01-L082']},
  galea:{mm:.5,low:.5,high:2,status:'T',rows:['01-L088','01-L089','01-L076']},
  loose:{mm:1,low:1,high:3,status:'T',rows:['01-L091','01-L092','01-L076']},
  lining:{mm:.15,low:.09,high:.21,status:'E',from:'occipital',rows:['01-L094','01-L095']},
  muscle:{mm:0,low:0,high:0,status:'T',rows:['01-L109']},
  skull:{mm:6.5,low:6.2,high:7,status:'M',rows:['01-L169']},
  slide:{mm:6,low:4.2,high:7.9,status:'E',from:'occipital',rows:['01-L122','01-L123','01-L127']}
 },
 parietal:{
  whole:{mm:7.1,low:4,high:11,status:'M',rows:['01-L037','01-L023','01-L024']},
  horn:{mm:.015,low:.01,high:.02,status:'A',rows:['01-L065','01-L066','01-L067']},
  epidermis:{mm:.062,low:.03,high:.094,status:'E',from:'vertex',rows:['01-L053','01-L069']},
  dermis:{mm:1.87,low:1.5,high:2.2,status:'M',rows:['01-L057','01-L058']},
  fat:{mm:3.5,low:.7,high:7.4,status:'S',rows:['01-L037','01-L083']},
  galea:{mm:.5,low:.5,high:2,status:'T',rows:['01-L088','01-L089','01-L076']},
  loose:{mm:1,low:1,high:3,status:'T',rows:['01-L091','01-L092','01-L076']},
  lining:{mm:.15,low:.09,high:.21,status:'E',from:'occipital',rows:['01-L094','01-L095']},
  muscle:{mm:0,low:0,high:0,status:'T',rows:['01-L109']},
  skull:{mm:6.1,low:4.4,high:7.4,status:'M',rows:['01-L170','01-L171','01-L164']},
  slide:{mm:6,low:4.2,high:7.9,status:'E',from:'occipital',rows:['01-L122','01-L123']}
 },
 temporal:{
  whole:{mm:9.5,low:6.9,high:12.9,status:'M',rows:['01-L032','01-L026','01-L027','01-L029']},
  horn:{mm:.015,low:.01,high:.02,status:'A',rows:['01-L065','01-L066','01-L067']},
  epidermis:{mm:.062,low:.03,high:.094,status:'E',from:'vertex',rows:['01-L053','01-L069']},
  dermis:{mm:1.87,low:1.5,high:2.2,status:'M',rows:['01-L057','01-L058']},
  fat:{mm:1.5,low:.7,high:3,status:'G',rows:['01-L032','01-L141','01-L083'],how:'guessed share of what the other layers leave'},
  galea:{mm:2,low:2,high:3,status:'T',rows:['01-L093']},
  loose:{mm:1,low:1,high:3,status:'T',rows:['01-L091','01-L092','01-L076']},
  lining:{mm:0,low:0,high:0,status:'T',rows:['01-L100']},
  muscle:{mm:3.05,low:2,high:8.7,status:'G',rows:['01-L032','01-L101'],how:'guessed share of what the other layers leave; at its thickest place this muscle measures 7.6 mm'},
  skull:{mm:2.8,low:2.2,high:3.5,status:'M',rows:['01-L173']},
  slide:{mm:6,low:4.2,high:7.9,status:'E',from:'occipital',rows:['01-L122','01-L123']}
 },
 occipital:{
  whole:{mm:6.6,low:4,high:11,status:'M',rows:['01-L033','01-L028','01-L038','01-L017']},
  horn:{mm:.015,low:.01,high:.02,status:'A',rows:['01-L065','01-L066','01-L067']},
  epidermis:{mm:.062,low:.03,high:.094,status:'E',from:'vertex',rows:['01-L053','01-L069']},
  dermis:{mm:1.53,low:1,high:2.2,status:'E',from:'vertex',rows:['01-L051','01-L063']},
  fat:{mm:3.34,low:.7,high:7.7,status:'S',rows:['01-L033','01-L050']},
  galea:{mm:.5,low:.5,high:2,status:'T',rows:['01-L088','01-L089','01-L076']},
  loose:{mm:1,low:1,high:3,status:'T',rows:['01-L091','01-L092','01-L076']},
  lining:{mm:.15,low:.09,high:.21,status:'M',rows:['01-L094','01-L095']},
  muscle:{mm:0,low:0,high:0,status:'T',rows:['01-L109']},
  skull:{mm:8.05,low:5.2,high:10.5,status:'M',rows:['01-L165','01-L174']},
  slide:{mm:6,low:4.2,high:7.9,status:'M',rows:['01-L122','01-L123']}
 },
 nape:{
  whole:{mm:20.7,low:10.4,high:31,status:'G',rows:['01-L033','01-L048'],how:'a guess between 10 and 31 mm: 6.6 mm at the back of the head plus 14 mm, a step that was measured between two places which both lie lower'},
  horn:{mm:.015,low:.01,high:.02,status:'A',rows:['01-L065','01-L066','01-L067']},
  epidermis:{mm:.062,low:.03,high:.094,status:'E',from:'vertex',rows:['01-L053','01-L069']},
  dermis:{mm:1.53,low:1,high:2.2,status:'E',from:'occipital',rows:['01-L051','01-L063']},
  fat:{mm:5.29,low:3.2,high:8.5,status:'S',rows:['01-L145'],how:'depth of a nerve below the skin, minus the skin'},
  galea:{mm:0,low:0,high:0,status:'T',rows:['01-L109','01-L105']},
  loose:{mm:0,low:0,high:0,status:'T',rows:['01-L111']},
  lining:{mm:.15,low:.09,high:.21,status:'E',from:'occipital',rows:['01-L094','01-L095']},
  muscle:{mm:13.65,low:3.5,high:24,status:'G',rows:['01-L048','01-L145'],how:'what the other layers leave of a guessed whole'},
  skull:{mm:3.4,low:1.4,high:5.4,status:'S',rows:['01-L165','01-L049']},
  slide:{mm:0,low:0,high:0,status:'T',rows:['01-L111']}
 }
}

/** Hair density, exit angle and direction for eleven regions.
 * factor: density over the back of the head. units: hair groups per cm2. angle: exit angle of straighter hair from the skin plane.
 * direction: (out, front, up), out is left on the left side and right on the right side. The crown is a whorl and has no single direction.
 * @returns {object} region: {title, factor, factorLow, factorHigh, units, angle, angleLow, angleHigh, direction, kinds, rows} [factor none, units per cm2, angle deg, direction none]
 * @equation hair = cos(angle) t + sin(angle) n, t = direction laid on the skin, n = outward normal
 * @source research file 04, table (a)
 * @limits angles outside the back of the head and most directions are statements of surgeons, not readings, and none is for coiled hair
 */
export const layoutTable={
 frontEdge:{title:'Front edge, first 1 cm',factor:.5,factorLow:.5,factorHigh:1.06,units:81,angle:15,angleLow:10,angleHigh:30,direction:[0,1,0],
  kinds:{factor:'assumption',units:'assumption',angle:'assumption',direction:'assumption'},rows:{factor:['04-D27'],units:['04-U01'],angle:['04-A09','04-A11','04-A12'],direction:['04-R04']}},
 frontCorner:{title:'Front corner',factor:.9,factorLow:.8,factorHigh:1.06,units:78,angle:12,angleLow:10,angleHigh:25,direction:[.3,.7,-.6],
  kinds:{factor:'assumption',units:'assumption',angle:'assumption',direction:'assumption'},rows:{factor:[],units:['04-U01'],angle:[],direction:['04-R05']}},
 frontal:{title:'Frontal, a third of the way back',factor:1.06,factorLow:1,factorHigh:1.12,units:81,angle:35,angleLow:30,angleHigh:40,direction:[.2,1,0],
  kinds:{factor:'measured',units:'assumption',angle:'assumption',direction:'assumption'},rows:{factor:['04-D03'],units:['04-U01'],angle:['04-A13'],direction:['04-R01']}},
 midScalp:{title:'Middle of the top',factor:1.05,factorLow:1,factorHigh:1.1,units:81,angle:45,angleLow:30,angleHigh:60,direction:[.2,1,0],
  kinds:{factor:'assumption',units:'assumption',angle:'assumption',direction:'assumption'},rows:{factor:[],units:['04-U01'],angle:['04-A11','04-A14'],direction:['04-R15']}},
 crown:{title:'Crown',factor:1.04,factorLow:1,factorHigh:1.1,units:82,angle:35,angleLow:20,angleHigh:50,direction:[0,0,0],
  kinds:{factor:'measured',units:'assumption',angle:'assumption',direction:'measured'},rows:{factor:['04-D04'],units:['04-U01'],angle:['04-A15'],direction:['04-W01']}},
 side:{title:'Side above the ear',factor:.85,factorLow:.74,factorHigh:.91,units:75,angle:20,angleLow:10,angleHigh:30,direction:[.1,.2,-1],
  kinds:{factor:'measured',units:'assumption',angle:'assumption',direction:'assumption'},rows:{factor:['04-D32','04-D36'],units:['04-U01'],angle:['04-A17'],direction:['04-R07']}},
 templePoint:{title:'Temple point',factor:.8,factorLow:.74,factorHigh:.91,units:73,angle:10,angleLow:5,angleHigh:15,direction:[0,-.9,-.4],
  kinds:{factor:'measured',units:'assumption',angle:'assumption',direction:'assumption'},rows:{factor:['04-D30','04-D40'],units:['04-U01'],angle:['04-A10','04-A16'],direction:['04-R06']}},
 sideburn:{title:'Sideburn',factor:.6,factorLow:.5,factorHigh:.8,units:70,angle:8,angleLow:5,angleHigh:15,direction:[0,-.06,-1],
  kinds:{factor:'assumption',units:'assumption',angle:'assumption',direction:'assumption'},rows:{factor:[],units:['04-U01'],angle:['04-A27'],direction:['04-R09']}},
 back:{title:'Back of the head',factor:1,factorLow:1,factorHigh:1,units:80,angle:40,angleLow:20,angleHigh:61,direction:[0,0,-1],
  kinds:{factor:'measured',units:'assumption',angle:'measured',direction:'assumption'},rows:{factor:['04-D05'],units:['04-U01'],angle:['04-A06','04-A07','04-A08'],direction:['04-R08']}},
 nape:{title:'Nape',factor:.9,factorLow:.8,factorHigh:1,units:76,angle:15,angleLow:10,angleHigh:25,direction:[.3,0,-1],
  kinds:{factor:'assumption',units:'assumption',angle:'assumption',direction:'measured'},rows:{factor:[],units:['04-U01'],angle:['04-A22','04-A23'],direction:['04-R03']}},
 behindEar:{title:'Behind the ear',factor:.85,factorLow:.74,factorHigh:.91,units:75,angle:15,angleLow:10,angleHigh:25,direction:[0,0,-1],
  kinds:{factor:'assumption',units:'assumption',angle:'assumption',direction:'assumption'},rows:{factor:[],units:['04-U01'],angle:['04-A24'],direction:[]}}
}

/** Pressing stiffness by region, for the law F = 0.012 D d + K (D/3)^1.2 max(0, d/h - 0.10)^1.5.
 * @returns {object} region: {title, K, low, high, kind, rows} [N]
 * @equation K = (force - soft part) / (dent / thickness - 0.10)^1.5 with a 3 mm tip
 * @source research file 09, table of K, rows 09-D05 to 09-D12
 * @limits evidence-press: force, dent and thickness come from three groups of people; Chinese adults only; no value for the nape
 */
export const pressTable={
 vertex:{title:'Top of the head',K:71,low:63.8,high:81.5,kind:'derived',rows:['09-D05'],
  how:'thickness from other people, because the study printed none for the top; with 5 mm of scalp K would be 50, with 7 mm 117'},
 frontScalp:{title:'Front scalp, between hairline and top',K:37,low:24.5,high:54.9,kind:'derived',rows:['09-D12'],
  how:'two tips of different size were mixed, so the drop from 96 to 37 is probably not real'},
 hairline:{title:'Front hairline',K:96,low:81.8,high:114,kind:'derived',rows:['09-D09']},
 upperSide:{title:'Upper side',K:111,low:105,high:118,kind:'derived',rows:['09-D06']},
 aboveEar:{title:'Side above the ear',K:73,low:68.2,high:76.1,kind:'derived',rows:['09-D07']},
 back:{title:'Back of the head',K:26,low:19.9,high:33.2,kind:'derived',rows:['09-D08']},
 temple:{title:'Temple',K:82,low:59.4,high:114,kind:'derived',rows:['09-D10']},
 brow:{title:'Between the brows',K:33,low:18.9,high:54.7,kind:'derived',rows:['09-D11'],
  how:'the study joined this force with the thickness of the place below it (that gave 46); recomputed with 5.3 mm. No hair here, not used on the scalp'}
}

/** Papers, books and data sets a reader can open.
 * @returns {Array} [title with year, link] in the order used by `rows` [none]
 * @equation none, bookkeeping
 * @source copied by a script from the research files 01 to 10
 * @limits some links lead to an abstract only, because the full text is not free
 */
const papers=[
 ['Todd & Kuenzel, J Anat 58:231-249 (1924)','https://pmc.ncbi.nlm.nih.gov/articles/PMC1249741/'],
 ['Parsons, J Anat 63:427-429 (1929)','https://pmc.ncbi.nlm.nih.gov/articles/PMC1250069/'],
 ['Brandmeir et al., Cureus 8:e792 (2016)','https://pmc.ncbi.nlm.nih.gov/articles/PMC5072663/'],
 ['Adegbite et al., Int J Legal Med (Nigerian men) (2025)','https://pmc.ncbi.nlm.nih.gov/articles/PMC12170741/'],
 ['Adegbite et al., Int J Legal Med (Nigerian women) (2026)','https://pmc.ncbi.nlm.nih.gov/articles/PMC13499785/'],
 ['Hona & Stephan, Int J Legal Med 138:519-535 (review of adult face and head tissue depth) (2024)','https://pmc.ncbi.nlm.nih.gov/articles/PMC10861615/'],
 ['Van Hoornweder et al., Neurobiol Aging (2024)','https://pmc.ncbi.nlm.nih.gov/articles/PMC11141186/'],
 ['Brigadoi & Cooper, Neurophotonics 2:025005 (2015)','https://pmc.ncbi.nlm.nih.gov/articles/PMC4478880/'],
 ['Babiloni et al., Electroencephalogr Clin Neurophysiol (1997)','https://europepmc.org/article/MED/9368493'],
 ['Peter et al., Indian J Dermatol Venereol Leprol 80:270-272 (2014)','https://ijdvl.com/lipedematous-scalp/'],
 ['Ungar et al., Laryngoscope Investig Otolaryngol (2018)','https://pmc.ncbi.nlm.nih.gov/articles/PMC6302726/'],
 ['Li et al., Skin Res Technol (2024)','https://pmc.ncbi.nlm.nih.gov/articles/PMC11289427/'],
 ['Ten et al., J Cosmet Dermatol (2022)','https://europepmc.org/article/MED/34587657'],
 ['Wu et al., Oper Neurosurg (2026)','https://europepmc.org/article/MED/43007716'],
 ['Peyster et al., AJR (1986)','https://europepmc.org/article/MED/3484861'],
 ['Yonemoto, Okajimas Folia Anat Jpn 45:83-97 (1968)','https://www.jstage.jst.go.jp/article/ofaj1936/45/2-3/45_83/_pdf'],
 ['Sung et al., Arch Plast Surg (2025)','https://pmc.ncbi.nlm.nih.gov/articles/PMC12445948/'],
 ['Oh, Arch Plast Surg 46:558-565 (2019)','https://pmc.ncbi.nlm.nih.gov/articles/PMC6882688/'],
 ['Vazquez-Herrera et al., J Eur Acad Dermatol Venereol (2018)','https://europepmc.org/article/MED/28859221'],
 ['Kourbaj et al., Skin Res Technol (2022)','https://pmc.ncbi.nlm.nih.gov/articles/PMC9907629/'],
 ['Ya-Xian et al., Arch Dermatol Res (1999)','https://europepmc.org/article/MED/10552214'],
 ['Sandby-Møller et al., Acta Derm Venereol 83:410-413 (2003)','https://medicaljournalssweden.se/actadv/article/download/11353/15110/45829'],
 ['Ekelem et al., Lasers Surg Med (2021)','https://europepmc.org/article/MED/32253781'],
 ['Trotta & Ní Annaidh, J Mech Behav Biomed Mater (quoting Hori et al. 1972) (2019)','https://researchrepository.ucd.ie/rest/bitstreams/43179/retrieve'],
 ['Bukhari et al., Ann Saudi Med (quoting Light 1949) (2004)','https://pmc.ncbi.nlm.nih.gov/articles/PMC6147847/'],
 ['Accaputo et al., Skin Appendage Disord (2019)','https://pmc.ncbi.nlm.nih.gov/articles/PMC11387884/'],
 ['Elsevier Complete Anatomy, "Epicranial aponeurosis"','https://www.elsevier.com/resources/anatomy/scalp-calvaria-and-meninges/scalp/epicranial-aponeurosis/16076'],
 ['Surgical textbook chapter 2 "Scalp and Temple", hosted copy','https://plasticsurgerykey.com/scalp-and-temple/'],
 ['Koga, surgical textbook chapter 4 "Soft Tissue of the Scalp and Temporal Regions", hosted copy','https://plasticsurgerykey.com/soft-tissue-of-the-scalp-and-temporal-regions/'],
 ['Cavelier et al., J Mater Sci Mater Med (2022)','https://pmc.ncbi.nlm.nih.gov/articles/PMC9805418/'],
 ['Wu X et al., BMC Musculoskelet Disord (2026)','https://europepmc.org/article/MED/41794728'],
 ['Choi et al., Ultrasound Med Biol (2019)','https://europepmc.org/article/MED/31311686'],
 ['Tajran & Das, StatPearls "Anatomy, Head and Neck, Scalp" (2026)','https://europepmc.org/article/MED/31855392'],
 ['Kim, Na & Park, Arch Plast Surg 46:241-247 (2019)','https://pmc.ncbi.nlm.nih.gov/articles/PMC6536877/'],
 ['Maker of the Laxometer, "New generation of the Laxometer" (clinic site)','https://parsamohebi.com/resources/publications/new-generation-of-the-laxometer/'],
 ['Trotta et al., J Biomech (2018)','https://researchrepository.ucd.ie/rest/bitstreams/37936/retrieve'],
 ['Phumyoo et al., J Craniofac Surg (2020)','https://europepmc.org/article/MED/32604295'],
 ['Shim et al., Korean J Anesthesiol 61:50-54 (2011)','https://pmc.ncbi.nlm.nih.gov/articles/PMC3155137/'],
 ['IT\'IS Foundation tissue database, density table (2024)','https://itis.swiss/virtual-population/tissue-properties/database/density/'],
 ['De Boer et al., Int J Legal Med 130:1371-1377 (2016)','https://pmc.ncbi.nlm.nih.gov/articles/PMC4976057/'],
 ['Lee et al., Personalized computational models of tissue-rearrangement in the scalp, Cleft Palate Craniofac J 58:438-445, supplement figure S1/S2 (replots in vivo data of Raposio et al. 1998) (2021)','https://par.nsf.gov/servlets/purl/10231931'],
 ['Flynn et al., Modeling the mechanical response of in vivo human skin under a rich set of deformations, Ann Biomed Eng (2011)','https://doi.org/10.1007/s10439-011-0292-7'],
 ['Alberini et al., Computational mechanical modeling of human skin for the simulation of reconstructive surgery procedures, Procedia Struct Integr 33:556-563 (2021)','https://doi.org/10.1016/j.prostr.2021.10.061'],
 ['Trotta et al., Evaluation of the head-helmet sliding properties in an impact test, J Biomech 75:28-34 (2018)','https://researchrepository.ucd.ie/rest/bitstreams/37936/retrieve'],
 ['Dikstein et al., The dependence of low-pressure indentation, slackness, and surface pH on age in forehead skin of women, J Soc Cosmet Chem 35:221-228 (1984)','https://library.scconline.org/v035n04/37'],
 ['Müller et al., A novel ultra-light suction device for mechanical characterization of skin, PLoS One 13:e0201440 (2018)','https://doi.org/10.1371/journal.pone.0201440'],
 ['Junker et al., A quantitative comparison of devices for in vivo biomechanical characterization of human skin, Mech Soft Mater 5:5 (2023)','https://www.research-collection.ethz.ch/server/api/core/bitstreams/86ae0d8b-3c6b-46ec-97b9-bf8f34ee35d1/content'],
 ['Hatt et al., Strain-dependent shear properties of human adipose tissue in vivo, J Mech Behav Biomed Mater 143:105924 (2023)','https://doi.org/10.1016/j.jmbbm.2023.105924'],
 ['Geerligs et al., Linear viscoelastic behavior of subcutaneous adipose tissue, Biorheology (2008)','https://doi.org/10.3233/bir-2008-0517'],
 ['Lear et al., In vivo stress relaxation of human scalp, J Mech Behav Biomed Mater 97:85-89 (2019)','https://doi.org/10.1016/j.jmbbm.2019.05.015'],
 ['Peereboom-Wynia JDR 1982, doctoral thesis on the human hair root, Erasmus University Rotterdam','https://repub.eur.nl/pub/31387/820224_Peereboom-Wynia,%20Johanna%20Dora%20Renske.pdf'],
 ['Narisawa Y, Kohda H 1995, SEM of extracted terminal hair follicles, Arch Dermatol Res','https://pubmed.ncbi.nlm.nih.gov/7487149/'],
 ['Bloch and Vigier, Bull Mem Soc Anthropol Paris ser. 5, 5:124-132 (1904)','https://archive.org/stream/s5bulletinsetmmo05sociuoft/s5bulletinsetmmo05sociuoft_djvu.txt'],
 ['Plomley B, Barber L 1991, The form of the hair follicle in the human scalp as an indicator of human relationships, Pap Proc R Soc Tasmania 125:45-54','https://eprints.utas.edu.au/13764/4/1991-plomley-form-hair-folicle.pdf'],
 ['Umar S et al 2022, A new universal follicular unit excision classification system, Clin Cosmet Investig Dermatol','https://pmc.ncbi.nlm.nih.gov/articles/PMC9249093/'],
 ['Fritsch, Sitzungsber K Preuss Akad Wiss Berlin 1896:491-511','https://archive.org/stream/sitzungsberichte1896deut/sitzungsberichte1896deut_djvu.txt'],
 ['Luther N 2012, Ethnische Unterschiede in der Hautphysiologie, Haarfollikelmorphologie, doctoral thesis, Charite Berlin','https://refubium.fu-berlin.de/bitstream/handle/fub188/8259/PRINTABLE_DA_the_last.pdf?sequence=1'],
 ['Plomley B, Barber L. The form of the hair follicle in the human scalp as an indicator of human relationships. Pap Proc R Soc Tasmania 125:45-54 (1991)','https://eprints.utas.edu.au/13764/4/1991-plomley-form-hair-folicle.pdf'],
 ['Lindelöf 1988 and textbook values, quoted by Mkentane K, PhD thesis, University of Cape Town (2016)','https://open.uct.ac.za/server/api/core/bitstreams/ddfed1e8-0223-40f4-924f-88284f0cec2e/content'],
 ['Ahmad M, Mohmand MH. Analysis of the changes in scalp hair angles: in vivo and in vitro comparison before and after tumescence. J Cosmet Dermatol 18:390-394 (2019)','https://doi.org/10.1111/jocd.12556'],
 ['Ahmad M. The battle begins: is strip surgery really necessary? J Cosmet Dermatol 19:2990-2994 (2020)','https://doi.org/10.1111/jocd.13325'],
 ['Zontos G et al. A geometric framework for predicting donor area thinning after follicular unit excision. J Cosmet Dermatol 25:e71156 (2026)','https://pmc.ncbi.nlm.nih.gov/articles/PMC13534747/'],
 ['Ahmad M. Comparison of hair shafts angles using a curved blade. Int J Trichology 10:68-70 (2018)','https://pmc.ncbi.nlm.nih.gov/articles/PMC5939005/'],
 ['Park JH, Ho YH, Manonukul K. A practical guide to hair graft placement (cites Unger 2004). Clin Cosmet Investig Dermatol 16:1777-1785 (2023)','https://pmc.ncbi.nlm.nih.gov/articles/PMC10349607/'],
 ['ILHT Dubai clinic page \'Natural direction of scalp hair and their angle\' (no study cited) (2023)','https://ilht.com/hair-directions/'],
 ['Dua A, Dua K. Follicular unit extraction hair transplant. J Cutan Aesthet Surg 3:76-81 (2010)','https://pmc.ncbi.nlm.nih.gov/articles/PMC2956961/'],
 ['Park JH et al. Ergonomics in follicular unit excision surgery. J Cosmet Dermatol 21:2146-2152 (2022)','https://pmc.ncbi.nlm.nih.gov/articles/PMC10138742/'],
 ['Mohmand MH, Ahmad M. Effect of follicular unit extraction on the donor area. World J Plast Surg 7:193-197 (2018)','https://pmc.ncbi.nlm.nih.gov/articles/PMC6066700/'],
 ['Park JH. Side-hairline correction in Korean female patients. Plast Reconstr Surg Glob Open 3:e336 (2015)','https://pmc.ncbi.nlm.nih.gov/articles/PMC4387158/'],
 ['Loussouarn G. African hair growth parameters. Br J Dermatol 145:294-297 (2001)','https://doi.org/10.1046/j.1365-2133.2001.04350.x'],
 ['Birnbaum MR et al. Evaluation of hair density in different ethnicities in a healthy American population using quantitative trichoscopic analysis. Skin Appendage Disord 4:304-307 (2018)','https://pmc.ncbi.nlm.nih.gov/articles/PMC6219221/'],
 ['Anaba EL et al. Hair density and hair shaft diameter of different severities of anterior scalp marginal traction alopecia in Nigerian women. Skin Appendage Disord 11:207-214 (2025)','https://pmc.ncbi.nlm.nih.gov/articles/PMC12136556/'],
 ['Moneib HA et al. Trichoscopy in healthy adult Egyptian females: normal values. Skin Appendage Disord 8:441-447 (2022)','https://pmc.ncbi.nlm.nih.gov/articles/PMC9672870/'],
 ['Yücel MA et al. Quantifying the impact of hair and skin characteristics on signal quality (fNIRS), bioRxiv preprint; later Nat Hum Behav 2025, doi 10.1038/s41562-025-02274-7 (2024)','https://pmc.ncbi.nlm.nih.gov/articles/PMC11565806/'],
 ['Rutnin S et al. Variation of hair follicle counts among different scalp areas: a quantitative histopathological study. Skin Appendage Disord 8:24-30 (2022)','https://pmc.ncbi.nlm.nih.gov/articles/PMC8787532/'],
 ['Asfiya A et al. Trichoscopic analysis of healthy Indian males. Indian Dermatol Online J 16:81-86 (2025)','https://pmc.ncbi.nlm.nih.gov/articles/PMC11753574/'],
 ['Umar S et al. A new universal follicular unit excision classification system. Clin Cosmet Investig Dermatol 15:1133-1147 (2022)','https://pmc.ncbi.nlm.nih.gov/articles/PMC9249093/'],
 ['Hariri A et al. Photoacoustic imaging as a tool for assessing hair follicular organization. Sensors 20:5848 (2020)','https://pmc.ncbi.nlm.nih.gov/articles/PMC7602872/'],
 ['Kidd W. The direction of hair in animals and man. London: A & C Black (public domain) (1903)','https://archive.org/download/cu31924003075425/cu31924003075425_djvu.txt'],
 ['Bernstein RM, Rassman WR. The aesthetics of follicular transplantation. Dermatol Surg 23:785-799 (authors\' web copy) (1997)','https://www.bernsteinmedical.com/research/aesthetics-of-follicular-transplantation/'],
 ['Kim J et al. Natural asymmetry in hair growth direction. J Craniofac Surg 36:e843-e845 (2025)','https://pmc.ncbi.nlm.nih.gov/articles/PMC12502931/'],
 ['van den Berg C, Khumalo NP, Ngoepe MN. Quantifying whole human hair scalp fibres of varying curl. J Microsc 297:227-251 (2025)','https://pmc.ncbi.nlm.nih.gov/articles/PMC11733847/'],
 ['Lasisi T et al. Quantifying variation in human scalp hair fiber shape and pigmentation. Am J Phys Anthropol 160:341-352 (2016)','https://www.amnh.org/content/download/410511/5944743/file/Lasisi%20-%202016%20-%20Quantifying%20variation%20in%20human%20scalp%20hair.pdf'],
 ['Patel MN, Patel N. Standardization and validation of scalp surface area measurement. Cureus 18(2):e104173 (2026)','https://pmc.ncbi.nlm.nih.gov/articles/PMC13019652/'],
 ['Jiménez F, Ruifernández JM. Distribution of human hair in follicular units. Dermatol Surg 25:294-298 (1999)','https://doi.org/10.1046/j.1524-4725.1999.08114.x'],
 ['Cottington EM, Kissinger RH, Tolgyesi WS. Observations on female scalp hair population, distribution, and diameter. J Soc Cosmet Chem 28:219-229 (1977)','https://library.scconline.org/is-cacheable/1708702648730/Observations-Female-Scalp-Hair-Population.pdf'],
 ['Issa NT, Tosti A. Trichoscopy for the hair transplant surgeon (review; quotes Bernstein and Rassman). Indian J Plast Surg 54:393-398 (2021)','https://pmc.ncbi.nlm.nih.gov/articles/PMC8719970/'],
 ['Yagyu K et al. Orientation of multi-hair follicles in nonbald men. Dermatol Surg 32:651-660 (2006)','https://doi.org/10.1111/j.1524-4725.2006.32137.x'],
 ['Chouhan K et al. Assessment of safe donor zone of scalp and beard for follicular unit extraction in Indian men: 580 cases. J Cutan Aesthet Surg 12:31-35 (2019)','https://pmc.ncbi.nlm.nih.gov/articles/PMC6484564/'],
 ['Ucheya RE, Igweh JC. Hair whorl patterns of Nigerians. J Exp Clin Anat (2005)','https://ajol.info/index.php/jeca/article/view/30910'],
 ['Schmidt H et al. Medial position and counterclockwise rotation of the parietal scalp hair-whorl. ScientificWorldJournal 8:848-854 (2008)','https://doi.org/10.1100/tsw.2008.113'],
 ['Park JH et al. Predicting the permanent safe donor area according to the position of the parietal whorl. Arch Plast Surg 41:277-284 (2014)','https://pmc.ncbi.nlm.nih.gov/articles/PMC4037775/'],
 ['Sundaram, Kumaresan, Srinivas. Determination of the epilation force. J Evol Med Dent Sci 8(12):893-895 (2019)','https://jemds.com/data_pdf/kumaresanmar-25-.pdf'],
 ['Wyness, McNeill, Prescott. Trichotillometry: the reliability and practicality of hair pluckability as a method of nutritional assessment. Nutr J 6:9 (2007)','https://doi.org/10.1186/1475-2891-6-9'],
 ['Van Neste, Leroy, Conil. Exogen hair characterization in human scalp. Skin Res Technol 13(4):436-443 (2007)','https://doi.org/10.1111/j.1600-0846.2007.00248.x'],
 ['Loussouarn. African hair growth parameters. Br J Dermatol 145(2):294-297 (2001)','https://doi.org/10.1046/j.1365-2133.2001.04350.x'],
 ['Chapman. The anchoring strengths of various chest hair root types. Clin Exp Dermatol 17(6):421-423 (1992)','https://doi.org/10.1111/j.1365-2230.1992.tb00250.x'],
 ['Prinz, Murray. On the pullout strength of human nasal hair. Materialia (author manuscript) (2021)','https://www.ssrl-uark.com/wp-content/uploads/2021/03/Manuscript-EndNote_Removed_FINAL.pdf'],
 ['Roersma et al. The failure behavior of the anchorage of hairs during slow extraction. J Biomech 34(3):319-325 (2001)','https://doi.org/10.1016/s0021-9290(00)00204-9'],
 ['Johnson. Exploring mechanical niches identified by hair follicle compression. Doctoral thesis, Durham University (2019)','https://etheses.durham.ac.uk/id/eprint/13346/1/Merged_24_oct_19.pdf'],
 ['Johnson et al. Pulling force deforms hair follicle root sheath nuclei and surrounding dermal collagen matrix. Exp Dermatol 28(7):862-866 (accepted manuscript) (2019)','https://durham-repository.worktribe.com/OutputFile/1303184'],
 ['Nithya, Srinivas, Shashidharan. Determination of force exerted during pull test. Int J Trichology 16:13-15 (2024)','https://doi.org/10.4103/ijt.ijt_82_22'],
 ['McDonald et al. Hair pull test: evidence-based update and revision of guidelines. J Am Acad Dermatol 76(3):472-477 (2017)','https://doi.org/10.1016/j.jaad.2016.10.002'],
 ['Web article quoting Myers, Hamilton. Regeneration and rate of growth of hairs in man. Ann N Y Acad Sci 53:562-568 (1951)','https://www.keratin.com/hair-biology/differences-in-human-hair-follicle-growth-rates-what-varies-why-it-varies-and-why-it-matters/'],
 ['Kamath, Hornby, Weigmann, J Soc Cosmet Chem 35:21-43 (1984)','https://library.scconline.org/v035n01/23'],
 ['Kamath, Hornby, Weigmann, J Soc Cosmet Chem 36:39-52 (1985)','https://library.scconline.org/v036n01/41'],
 ['Porter CE, Dixon F, Khine CC, Pistorio B, Bryant H, de la Mettrie R. The behavior of hair from different countries. J Cosmet Sci 60:97-109 (2009)','https://library.scconline.org/v060n02/18'],
 ['Malinauskyte E, Mateo K, Abegunde A, Adlam C. Methods adapted to evaluate products for textured hair: Combing force and breakage. Int J Cosmet Sci 48(Suppl 1):S70-83 (2026)','https://pmc.ncbi.nlm.nih.gov/articles/PMC13727708/'],
 ['Evans TA. Use of single fibre fatiguing experiments to understand breakage in textured hair Part I. Int J Cosmet Sci 48(Suppl 1):S33-47 (2026)','https://pmc.ncbi.nlm.nih.gov/articles/PMC13727698/'],
 ['Robbins CR. Load-elongation of single hair fiber coils. J Soc Cosmet Chem 34:227-239 (1983)','https://library.scconline.org/v034n05/16'],
 ['Yu Y, Yang W, Wang B, Meyers MA. Structure and mechanical behavior of human hair. Mater Sci Eng C 73:152-163 (2017)','https://meyersgroup.ucsd.edu/papers/journals/Meyers%20434.pdf'],
 ['Razor cartridge. US patent application US20140026424A1','https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/20140026424'],
 ['Szczot M, Bouchatta O, et al. PIEZO2-dependent rapid pain system in humans. Preprint (Research Square rs-5419152), main text and Extended Fig 3 (2024)','https://assets-eu.researchsquare.com/files/rs-5419152/v1/52de0e7b2946bc79d9fc40b3.pdf'],
 ['Moore W, et al. Robust coupling between the C-tactile afferent and the hair follicle in humans. J Physiol (2025)','https://pmc.ncbi.nlm.nih.gov/articles/PMC12369303/'],
 ['Kunchi C, Venkateshan KC, Reddy ND, Adusumalli RB. Correlation between mechanical and thermal properties of human hair. Int J Trichology 10:204-210 (2018)','https://pmc.ncbi.nlm.nih.gov/articles/PMC6290292/'],
 ['van den Berg C, Khumalo NP, Ngoepe MN. Quantifying whole human hair scalp fibres of varying curl: a micro-computed tomographic study. J Microsc 297:227-251 (2024)','https://pmc.ncbi.nlm.nih.gov/articles/PMC11733847/'],
 ['Inoue K, Motomura M, Iimura T, Sonoda T. Estimation of fiber cutting load of hair-cutting scissors (in Japanese). J Jpn Soc Technol Plast 47(540):69-73 (2006)','https://www.jstage.jst.go.jp/article/sosei/47/540/47_540_69/_pdf'],
 ['Iimura T, Sonoda T, Inoue K. Development of scissors containing no nickel with new Co-based alloy (in Japanese). Iwate Industrial Research Institute report 12 (2005)','https://www2.pref.iwate.jp/~kiri/study/report/2004/pdf/H16-28.pdf'],
 ['Gaines M, Page I, Miller N, Crosby A, Greenvall B, Grason G. Quantitative characterization of curly hair phenotypes. Patent application US 2025/0085269 A1','https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/20250085269'],
 ['Alsayed et al. 2021, Diagnostics','https://pmc.ncbi.nlm.nih.gov/articles/PMC7913180/'],
 ['derived from Daixi Dreadology, hair ounces to loc count','https://daixidreadology.com/blogs/locs-insights/hair-ounces-to-loc-count'],
 ['Malinauskyte et al. 2026, Int J Cosmet Sci','https://pmc.ncbi.nlm.nih.gov/articles/PMC13727708/'],
 ['Robbins and Reich 1986, J Soc Cosmet Chem 37','https://library.scconline.org/v037n03/33'],
 ['Gourion-Arsiquaud et al., Hair curl type, hair habits and scalp health, part 1: clinical studies (Int J Cosmet Sci) (2026)','https://pmc.ncbi.nlm.nih.gov/articles/PMC13727697/'],
 ['Lu et al., International Skin Spectra Archive (Sci Data) with its open data file, DOI 10.6084/m9.figshare.28228571.v4 (2025)','https://pmc.ncbi.nlm.nih.gov/articles/PMC11930939/'],
 ['El Kadi et al., open trichoscopy pictures of normal scalp in women of African descent (Mendeley Data) (2026)','https://data.mendeley.com/datasets/8g3vwcn2ty/1'],
 ['Age-related changes in scalp biophysical parameters: 20s and 50s age groups (Skin Res Technol) (2023)','https://pmc.ncbi.nlm.nih.gov/articles/PMC10408001/'],
 ['Ding et al., Scalp aging characteristics and visual attention between genders in the Chinese population (Front Med) (2026)','https://pmc.ncbi.nlm.nih.gov/articles/PMC12908030/'],
 ['Dikstein S, Hartzshtark A, Bercovici P, The dependence of low-pressure indentation, slackness, and surface pH on age in forehead skin of women, J Soc Cosmet Chem 35:221-228 (1984)','https://library.scconline.org/v035n04/37'],
 ['Shah P, Luximon Y, Luximon A, Measurement of soft tissue deformation at discomfort and pain threshold in different regions of the head, Ergonomics (accepted manuscript) (2022)','https://ira.lib.polyu.edu.hk/bitstream/10397/95272/1/Measurement_Pressure_Threshold.pdf'],
 ['Yang W, He R, Goossens R, Huysmans T, Pressure sensitivity for head, face and neck in relation to soft tissue, Appl Ergon 106:103916 (2023)','https://repository.tudelft.nl/file/File_70a9318d-a0ee-472d-a506-1258ec6be536'],
 ['Cortes D, Bone conduction transducers: output force dependency on load condition, thesis, Chalmers University of Technology (2002)','https://publications.lib.chalmers.se/records/fulltext/122966.pdf'],
 ['Veijgen N, Skin friction: a novel approach to measuring in vivo human skin, doctoral thesis, University of Twente (2013)','https://ris.utwente.nl/ws/files/6061243/thesis_N_Veijgen.pdf'],
 ['Derler S, Gerhardt LC, Tribology of skin: review and analysis of experimental results for the friction coefficient of human skin, Tribol Lett 45:1-27 (2012)','https://www.dora.lib4ri.ch/empa/dload/empa:5111/PDF/view'],
 ['Chen K et al, Physiological characteristics of scalp skin with high sebum production, Skin Res Technol 32:e70376 (2026)','https://pmc.ncbi.nlm.nih.gov/articles/PMC13464430/'],
 ['Ye Y et al 2023, Diagnosis of androgenetic alopecia with high-resolution MRI, Skin Res Technol','https://pmc.ncbi.nlm.nih.gov/articles/PMC10280341/'],
 ['Martínez-Velasco MA et al. The hair shedding visual scale. Dermatol Ther 7:155-165 (2017)','https://pmc.ncbi.nlm.nih.gov/articles/PMC5336434/'],
 ['Menkart, Wolfram, Mao, J Soc Cosmet Chem 17:769-787 (1966)','https://library.scconline.org/is-cacheable/1708624564947/Caucasian-Hair-Negro-Hair-Wool.pdf'],
 ['Chapman. The bare:ensheathed anagen root ratio as a function of the speed of epilation. Clin Exp Dermatol 17(2):99-101 (1992)','https://doi.org/10.1111/j.1365-2230.1992.tb00173.x'],
 ['McMullen RL et al. Physicochemical properties of textured hair. J Cosmet Sci 72 (Special Edition):711-730 (2021)','https://library.scconline.org/v072nSE/86'],
 ['Barnes HA, Roberts GP. The non-linear viscoelastic behaviour of human hair at moderate extensions. Int J Cosmet Sci 22:259-264 (2000)','https://europepmc.org/article/MED/18503412'],
 ['Ngoepe MN, Cloete E, van den Berg C, Khumalo NP. The evolving mechanical response of curly hair fibres subject to fatigue testing. J Mech Behav Biomed Mater 118:104394 (2021)','https://europepmc.org/article/MED/33691230'],
 ['New, Daniels, Gummer 2018, Int J Cosmet Sci','https://ualresearchonline.arts.ac.uk/id/eprint/13297/1/New_et_al-2018-International_Journal_of_Cosmetic_Science.pdf'],
 ['Alchorne et al., Dermatology in black skin (An Bras Dermatol; review) (2024)','https://pmc.ncbi.nlm.nih.gov/articles/PMC11074564/'],
 ['Schafer, The colour of the human skull (Forensic Sci Int) (2001)','https://europepmc.org/article/MED/11230946'],
 ['Umar & Khanna, Papular acne keloidalis nuchae treatment success using follicular unit excision (JAAD Case Rep) (2023)','https://pmc.ncbi.nlm.nih.gov/articles/PMC10445098/'],
 ['Younis et al., Forehead reduction using the subsuperficial galea dissection plane (Cureus) (2026)','https://pmc.ncbi.nlm.nih.gov/articles/PMC13624427/'],
 ['Kartum et al., SCALP and temporal fascia in the cranio-orbito-zygomatic approach (Acta Neurochir) (2026)','https://pmc.ncbi.nlm.nih.gov/articles/PMC13427913/'],
 ['Umar et al., A new universal follicular unit excision classification system (Clin Cosmet Investig Dermatol) (2022)','https://pmc.ncbi.nlm.nih.gov/articles/PMC9249093/'],
 ['Pradhan S, Hansen A, Chakrabarti BK. Failure processes in elastic fiber bundles. Rev Mod Phys 82:499-555 (arXiv 0808.1375) (2010)','https://arxiv.org/pdf/0808.1375'],
 ['Vorechovsky M, Chudoba R. Stochastic modeling of multi-filament yarns: II. Random properties over the length and size effect. Int J Solids Struct 43:435-458 (2006)','https://www.fce.vutbr.cz/STM/vorechovsky.m/papers/2j.pdf'],
 ['Beatty et al., Viscoelastic Properties of Human Facial Skin and Comparisons with Facial Prosthetic Elastomers. Materials 16:2023 (2023)','https://pmc.ncbi.nlm.nih.gov/articles/PMC10004410/'],
 ['Warren PB, Ball RC, Goldstein RE. Why clothes do not fall apart: tension transmission in staple yarns. Phys Rev Lett 120:158001 (arXiv 1804.07606) (2018)','https://arxiv.org/pdf/1804.07606'],
 ['Schwartz AM, Knowles DC. Frictional effects in human hair. J Soc Cosmet Chem 14:455-463 (1963)','https://library.scconline.org/v014n09/29'],
 ['Scott GV, Robbins CR. Stiffness of human hair fibers. J Soc Cosmet Chem 29:469-485 (1978)','https://library.scconline.org/v029n08/30'],
 ["Afrobella (blog), The World's Longest Locs, 20 July 2010",'https://www.afrobella.com/2010/07/20/the-worlds-longest-locs/'],
 ['Radiology textbook chapter "Scalp", hosted copy','https://radiologykey.com/scalp/'],
 ['Kim et al. How the lifting amount of endoscopic brow lifts is influenced by supraorbital nerve tension and brow gliding-layer mobility. Plast Reconstr Surg 152:237e-247e (2023)','https://doi.org/10.1097/prs.0000000000010210']
]

/** Research rows used above: what was measured, the numbers found, on whom and where, and the place of the paper in `papers`.
 * @returns {object} row number: [what, found, who, paper] [unit inside `found`]
 * @equation none, bookkeeping
 * @source copied by a script from the research files 01 to 10; an empty `found` means that the finding was words, not a number
 * @limits only the rows that a number in this file names are here
 */
const rows={
 '01-L001':['whole scalp thickness, skin surface to bone','6.06 (4.94 to 7.18) mm','US adults, fresh unembalmed cadavers, both sexes, White and Black mixed, n = 21, vertex',0],
 '01-L006':['whole scalp thickness, skin surface to bone','5.7 (5.4 to 5.8) mm','living students, London, n = 5, midline from above the forehead to the back of the head',1],
 '01-L007':['whole scalp thickness, skin surface to bone','4 mm','living students, London, n = 5, forehead',1],
 '01-L008':['whole scalp thickness, skin surface to bone','5.03 mm','US deep-brain-stimulation patients, mean age 66 y, n = 231, midline over the coronal suture (front of the crown)',2],
 '01-L009':['whole scalp thickness, skin surface to bone','6.39 (2.49 to 9.53) mm','Nigerian men 18-100 y, n = 53, vertex',3],
 '01-L012':['whole scalp thickness, skin surface to bone','4.77 (2.77 to 8.44) mm','Nigerian men, n = 53, frontal eminence (upper forehead), right',3],
 '01-L014':['whole scalp thickness, skin surface to bone','5.54 (1.18 to 9.96) mm','Nigerian women, n = 29, vertex',4],
 '01-L015':['whole scalp thickness, skin surface to bone','4.36 (1.6 to 7.69) mm','Nigerian women, n = 32, frontal eminence (upper forehead), right',4],
 '01-L017':['whole scalp thickness, skin surface to bone','6 (4 to 8) mm','adults, pooled world literature, n = 2273, back of the head, most posterior point (opisthocranion)',5],
 '01-L018':['whole scalp thickness, skin surface to bone','5 (3.5 to 6.5) mm','adults, pooled world literature, n = 2272, vertex',5],
 '01-L020':['soft tissue thickness, skin surface to skull','7.6 (7 to 8.1) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, mid-frontal, midline (Fz)',6],
 '01-L021':['soft tissue thickness, skin surface to skull','6 (5.8 to 6.6) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, mid-frontal, beside the midline (F3, F4)',6],
 '01-L023':['soft tissue thickness, skin surface to skull','6.7 (6.6 to 7.5) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, upper parietal, beside the crown (C3, C4)',6],
 '01-L024':['soft tissue thickness, skin surface to skull','8.9 (8.2 to 9.9) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, rear parietal (P3, P4)',6],
 '01-L026':['soft tissue thickness, skin surface to skull','10.1 (9.4 to 12.9) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, front temple over the temporalis muscle (F7, F8)',6],
 '01-L027':['soft tissue thickness, skin surface to skull','8.3 (7.5 to 9.7) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, rear temple (T5, T6)',6],
 '01-L028':['soft tissue thickness, skin surface to skull','6.6 (5.8 to 7.3) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, occipital (O1, O2)',6],
 '01-L029':['whole scalp thickness, skin surface to bone','9.08 mm','MNI-ICBM152 averaged adult template, n = 1, temple (T7)',7],
 '01-L032':['whole scalp thickness, skin surface to bone','9.5 (6.9 to 12.1) mm','adult volunteers; number not in the abstract, temporal areas',8],
 '01-L033':['whole scalp thickness, skin surface to bone','6.6 (5.3 to 7.9) mm','adult volunteers; number not in the abstract, parieto-occipital areas',8],
 '01-L034':['whole scalp thickness, skin surface to bone','4.8 (3.7 to 5.9) mm','adult volunteers; number not in the abstract, frontal areas',8],
 '01-L036':['whole scalp thickness, skin surface to bone','5.5 (2.8 to 8.1) mm','normal Indian adults, 16 men and 14 women, 18-83 y, n = 30, frontal',9],
 '01-L037':['whole scalp thickness, skin surface to bone','7.1 (4 to 11) mm','normal Indian adults, 16 men and 14 women, 18-83 y, n = 30, parietal',9],
 '01-L038':['whole scalp thickness, skin surface to bone','7.75 (5 to 11) mm','normal Indian adults, 16 men and 14 women, 18-83 y, n = 30, occipital',9],
 '01-L042':['whole scalp thickness, skin surface to bone','8 mm','adults 18-85 y, Israel; 236 sides of 120 people, temporoparietal, 70 mm from the ear canal, age 20-29 y',10],
 '01-L043':['whole scalp thickness, skin surface to bone','5 mm','adults 18-85 y, Israel; 236 sides of 120 people, temporoparietal, age 80-89 y',10],
 '01-L045':['whole scalp thickness, skin surface to bone','5.76 (4.62 to 6.9) mm','Chinese adults without hair loss, n = 30, vertex, 2 cm left of the midline',11],
 '01-L046':['whole scalp thickness, skin surface to bone','5.5 mm','adults, Türkiye, n = 52, frontal hairline',12],
 '01-L048':['extra soft tissue at lower compared with upper suboccipital sites','14.14 (3.83 to 24.45) mm','cadaver heads, BMI 16.6-43.7, upper neck compared with occiput',13],
 '01-L049':['thinner bone at lower compared with upper suboccipital sites','-4.62 (-6.61 to -2.63) mm','cadaver heads, BMI 16.6-43.7, upper neck compared with occiput',13],
 '01-L050':['fat pad thickness at the inion and body mass','','control, obese and Cushing patients, occiput at the inion',14],
 '01-L051':['skin thickness (epidermis + dermis)','1.61 (1.38 to 1.84) mm','Chinese adults without hair loss, n = 30, vertex',11],
 '01-L052':['tissue between dermis and skull (subcutis + galea + loose layer + pericranium)','4.14 (3.04 to 5.24) mm','Chinese adults without hair loss, n = 30, vertex',11],
 '01-L053':['epidermis thickness (living layers; horny layer apparently not included)','62 (30 to 94) um','Japanese cadavers, 16 men and 14 women, 28-90 y, n = 30, vertex',15],
 '01-L054':['dermis thickness','1.6 (0.82 to 2.21) mm','Japanese cadavers 28-47 y, n = 9, vertex',15],
 '01-L055':['dermis thickness','1.03 (0.48 to 1.76) mm','Japanese cadavers 60-90 y, n = 19, vertex',15],
 '01-L057':['skin thickness (epidermis + dermis)','1.99 (1.68 to 2.3) mm','Korean men 21 y and older, n = 40, temporoparietal',16],
 '01-L058':['skin thickness (epidermis + dermis)','1.9 (1.62 to 2.18) mm','Korean women 21 y and older, n = 20, temporoparietal',16],
 '01-L063':['order of scalp skin thickness by region','','Korean burn patients, n = 14, vertex, occipital, temporoparietal',17],
 '01-L064':['epidermis thickness','100 um','women without hair loss, n = 3, frontal hairline',18],
 '01-L065':['stratum corneum thickness on the scalp','15 um','not measured, scalp',19],
 '01-L066':['number of stratum corneum cell layers','12 (10 to 14) cell layers','adults and children, all body sites, n = 301, scalp',20],
 '01-L067':['stratum corneum thickness and skin pigmentation (not the scalp)','14.8 (10 to 19.6) um','healthy volunteers of Nordic ancestry, n = 71, forearm, shoulder, buttock',21],
 '01-L069':['effect of scalp region on epidermis thickness','','adults with and without hair loss, n = 32, five scalp sites',22],
 '01-L075':['share of the scalp that is subcutis','38.5 % of scalp thickness','men 30-50 y',23],
 '01-L076':['share of the scalp that is galea + loose areolar layer','31 % of scalp thickness','men 30-50 y',23],
 '01-L081':['subcutaneous fat thickness','3.1 mm','women, n = 6',24],
 '01-L082':['fat thickness between galea and dermis','4 (3.06 to 4.94) mm','normal Turkish adults, n = 78',9],
 '01-L083':['subcutaneous fat thickness','3 mm','African woman, about 66 y, normal scalp, n = 1, parietal',25],
 '01-L088':['galea thickness','0.5 mm','textbook statement (cites Brennan et al. 2015), whole galea',26],
 '01-L089':['galea thickness','1 to 2 mm','textbook statement, whole galea',27],
 '01-L091':['loose areolar layer thickness','1 to 3 mm','textbook statement citing Tremolada et al. 1994 (11 cadavers), whole scalp',27],
 '01-L092':['loose areolar layer thickness','1 to 3 mm','textbook statement, whole scalp',28],
 '01-L093':['temporoparietal fascia thickness (the galea layer at the temple)','2 to 3 mm','textbook statement, temple',27],
 '01-L094':['pericranium thickness','131 (92 to 170) um','donors 66-96 y, n = 5, back of the skull (paper: "posterior pericranium")',29],
 '01-L095':['pericranium thickness','157 (108 to 206) um','donors 66-96 y, n = 5, back of the skull (paper: "posterior pericranium")',29],
 '01-L100':['pericranium under the temporalis muscle','0 mm','textbook, temple',28],
 '01-L101':['temporalis muscle thickness','7.6 (6.5 to 8.7) mm','healthy young adults, mean age 22 y, n = 61, front temple',30],
 '01-L102':['depth of the frontalis muscle under the skin (= skin + subcutis on the forehead)','2.5 (2.3 to 2.8) mm','Korean adults, n = 40, forehead, seven points',31],
 '01-L105':['borders of the scalp','','textbook, whole scalp',32],
 '01-L109':['where the galea starts, ends and attaches','','textbook, front, back and sides',26],
 '01-L110':['front anchor of the scalp: the frontalis muscle has no bony attachment','','textbook, forehead',156],
 '01-L111':['border of the sliding layer','','textbook citing Tolhurst et al. 1991, whole scalp',27],
 '01-L118':['total up-and-down travel of the scalp (laxity)','19.4 (15.68 to 23.12) mm','living men, hair transplant patients of a clinic in Seoul, mean age 33 y, n = 109, occipital donor area',33],
 '01-L121':['part of the travel that is skin stretch (elasticity)','7.2 (5.45 to 8.95) mm','living women, hair transplant patients of a clinic in Seoul, mean age 31 y, n = 93, occipital donor area',33],
 '01-L122':['part of the travel that is sliding over the skull (glidability)','12.1 (8.42 to 15.78) mm','living men, hair transplant patients of a clinic in Seoul, mean age 33 y, n = 109, occipital donor area',33],
 '01-L123':['part of the travel that is sliding over the skull (glidability)','10.8 (8.31 to 13.29) mm','living women, hair transplant patients of a clinic in Seoul, mean age 31 y, n = 93, occipital donor area',33],
 '01-L124':['what the Laxometer II measures','','device description, donor area at the back of the head',34],
 '01-L126':['one-way travel from rest before the scalp stops following a gripping probe, side to side','15.1 (12.1 to 18) mm','unfixed heads, Caucasian donors 73-86 y, n = 5, vertex',35],
 '01-L127':['low-force phase at the start of the movement','','unfixed heads, Caucasian donors 73-86 y, n = 5, vertex',35],
 '01-L141':['depth of the superficial temporal artery, frontal branch','2.7 mm','19 Thai embalmed cadavers and 14 volunteers, n = 33, side of the forehead',36],
 '01-L145':['depth of the greater occipital nerve','6.8 (5 to 10.1) mm','healthy volunteers 22-37 y, n = 17, superior nuchal line, 21-23 mm beside the occipital protuberance',37],
 '01-L155':['density of skin','1109 (1100 to 1125) kg/m3','compiled from earlier measurements, body skin and tissues, n = 10, not scalp specific',38],
 '01-L156':['density of subcutaneous fat','911 (812 to 961) kg/m3','compiled from earlier measurements, body skin and tissues, n = 23, not scalp specific',38],
 '01-L157':['density of connective tissue','1027 (961 to 1068) kg/m3','compiled from earlier measurements, body skin and tissues, n = 2, not scalp specific',38],
 '01-L158':['density of tendon and ligament','1142 (1110 to 1174) kg/m3','compiled from earlier measurements, body skin and tissues, n = 20, not scalp specific',38],
 '01-L163':['skull thickness','6.77 (4.51 to 9.03) mm','adults of African descent, forensic autopsies in the Netherlands (85 men, 26 women, mean age 39 y), n = 111, frontal bone, just beside the frontal crest at the saw line',39],
 '01-L164':['skull thickness','4.39 (3.18 to 5.6) mm','adults of African descent, forensic autopsies in the Netherlands (85 men, 26 women, mean age 39 y), n = 111, side of the skull at its greatest breadth (euryon)',39],
 '01-L165':['skull thickness','8.05 (5.65 to 10.45) mm','adults of African descent, forensic autopsies in the Netherlands (85 men, 26 women, mean age 39 y), n = 111, occipital bone, most posterior point',39],
 '01-L166':['skull thickness (compact + spongy bone)','5.7 (5.3 to 7) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, low forehead (Fp1, Fp2)',6],
 '01-L167':['skull thickness (compact + spongy bone)','7.1 (6.3 to 8.5) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, mid-frontal (F3, F4)',6],
 '01-L168':['skull thickness (compact + spongy bone)','7.2 (7 to 7.9) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, mid-frontal, midline (Fz)',6],
 '01-L169':['skull thickness (compact + spongy bone)','6.2 (6.2 to 7) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, vertex (Cz)',6],
 '01-L170':['skull thickness (compact + spongy bone)','6.1 (5.5 to 6.7) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, upper parietal (C3, C4)',6],
 '01-L171':['skull thickness (compact + spongy bone)','6.6 (5.5 to 7.4) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, rear parietal (P3, P4)',6],
 '01-L173':['skull thickness (compact + spongy bone)','2.3 (2.2 to 3.5) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, temple (T3, T4)',6],
 '01-L174':['skull thickness (compact + spongy bone)','5.7 (5.2 to 6.9) mm','72 younger women; low/high also cover 53 younger men (22-35 y) and 58 women and 67 men aged 65-85 y, n = 250, occipital (O1, O2)',6],
 '02-C08':['Membrane law fitted to the living scalp curve (derived)','0.0166 (0.0118 to 0.0282) N/mm (A), B = 13.9','10 living patients during scalp surgery, scalp, freed 15 cm',40],
 '02-C18':['In-plane tests do not predict out-of-plane lift','','volunteers, forearm and upper arm',41],
 '02-F01':['How far living scalp moves when its cut edge is pulled along the skull, freed 1 cm','10.1 (8 to 15.5) mm','10 living patients during scalp surgery, scalp, midline',40],
 '02-F03':['How far living scalp moves when its cut edge is pulled along the skull, freed 15 cm','24.9 (19 to 34.1) mm','10 living patients during scalp surgery, scalp, midline',40],
 '02-F20':['Natural stretch of skin, taken from the scalp study of Gambarotta 2005','1.075 (1.05 to 1.1) stretch ratio','10 men, midline scalp flaps',42],
 '02-G01':['Sideways travel of the intact scalp over the skull before a pressed probe starts to slip on the skin','12 (9.7 to 18) mm','5 unfixed cadaver heads, 73-86 yr, vertex',43],
 '02-G03':['Force needed for the first part of the slide','','5 unfixed cadaver heads, 73-86 yr, vertex',43],
 '02-G04':['Friction coefficient of helmet lining fabric on scalp skin','0.29 +/- 0.07','5 unfixed cadaver heads, 73 to 86 years, top of the head',43],
 '02-G15':['Upward movement of the brow in a brow lift','5.8 +/- 1 mm','50 fresh cadaver half faces, forehead and brow',157],
 '02-G16':['Share of the brow movement that comes from the glide layer','60 %','50 fresh cadaver half faces, galeal fat pad',157],
 '02-F21':['Resting tension of living scalp across the midline, read from the force that brings a cut edge back','0.02 (0.005 to 0.1) N/mm','10 living patients during scalp surgery, scalp, midline',40],
 '02-P01':['Lift of head skin by a light pull on a 5 mm spot','0.37 (0.37 to 0.68) mm','women, 20-70 yr, forehead',44],
 '02-P03':['Suction that lifts skin by 1 mm in a 6 mm opening, head and forearm','32.8 mbar on the head, 60.4 mbar on the forearm','5 men, 20-40 yr, forehead over the temple and forearm',46],
 '02-P05':['Lift of forehead skin at strong suction, 6 mm opening','1.39 (1.09 to 1.57) mm','2 volunteers, forehead',45],
 '02-S01':['Apparent Young\'s modulus of head skin at small normal deformation (press and pull agree)','8.6 kPa','5 men, 20-40 yr, forehead over the temple',46],
 '02-S23':['Shear stiffness of living subcutaneous fat','0.752 kPa','10 women, buttock',47],
 '02-S24':['Shear modulus of subcutaneous fat, tiny strain','7.5 kPa','pig fat ex vivo, subcutis',48],
 '02-V01':['Force lost while living scalp is held stretched','44 (44 to 65) %','14 patients, 59-90 yr, scalp wounds 9-41 mm wide',49],
 '02-V02':['Relaxation time of living scalp','270 s','14 patients, 59-90 yr, scalp wounds 9-41 mm wide',49],
 '02-V03':['Scalp gap that stays closed one minute after a held stretch of 300 s and of 1800 s','30 (30 to 42) %','14 patients, 59-90 yr, scalp wounds 9-41 mm wide',49],
 '02-V07':['Rebound of head skin 6 s after a light press','80.5 (65.5 to 80.5) %','443 women, 20-70 yr, forehead',44],
 '02-V17':['Growth of a skin dome under steady suction for 10 s, over its height at full suction','10.1 %','143 adults, evenly spread over age, sex and race, forehead',151],
 '02-V18':['Way back of the same dome within 3 s after release, over its height at full suction','38.2 +/- 1.19 %','143 adults, evenly spread over age, sex and race, forehead',151],
 '03-D10':['Vertical depth of the follicle, vertex','4.92 (3.92 to 5.92) mm','healthy Chinese adults, n = 19, vertex',135],
 '03-D11':['Vertical depth of the follicle, occiput','4.75 (3.79 to 5.71) mm','healthy Chinese adults, n = 19, occipital',135],
 '03-D21':['Resting place of the club hair','','people in general, scalp',50],
 '03-D22':['Bulge and club end coincide in telogen','','adults, scalp and eyebrow',51],
 '03-D31':['Vertical depth of the coiled follicle','2 to 3 mm','people of African descent, two men from Congo and Ghana with tightly coiled hair, n = 2, parietal scalp',52],
 '03-M01':['Rule for the exit angle: 102 deg minus 0.39 times the main turn','72 (57 to 83) deg from the skin plane','people of African descent, two groups of an autopsy series, n = 13, scalp',53],
 '03-M02':['Vertical depth of a growing coiled bulb, value for the model','2.65 (2 to 3.4) mm','nobody: a calculation, scalp',52],
 '03-M03':['Vertical depth of the club in a resting coiled follicle (computed)','1.2 (1 to 1.7) mm','nobody: a calculation, scalp',50],
 '03-M05':['Check of the assumed scale in P20 to P22','2.1 to 3.3 mm','Chinese, two photographs, n = 5, scalp',53],
 '03-P08':['Net turning of extracted type 4c grafts','131 (97 to 156) deg','one patient with type 4c hair, n = 33, scalp donor area',54],
 '03-P15':['Exit angle, traced photographs','77 (60 to 91) deg','people of African descent, two groups of an autopsy series, n = 29, scalp',53],
 '03-P16':['Main turn from pore to hook, traced photographs','76 (49 to 114) deg','people of African descent, two groups of an autopsy series, n = 14, scalp',53],
 '03-P17':['Reversed hook at the bulb, traced photographs','45 (18 to 61) deg','people of African descent, two groups of an autopsy series, n = 21, scalp',53],
 '03-P20':['Vertical depth, traced photographs','2.65 (2.29 to 3.01) mm','people of African descent, two groups of an autopsy series, n = 14, scalp',53],
 '03-P21':['Main turn of the strongly bent group','112 (99 to 125) deg','people of African descent, two groups of an autopsy series, n = 7, scalp',53],
 '03-P22':['Main turn of the open-curve group','46 (32 to 60) deg','people of African descent, two groups of an autopsy series, n = 6, scalp',53],
 '03-P25':['Main turn from pore to hook, 1904 figure','98 (95 to 101) deg','people of African descent, one follicle of two men, n = 1, parietal scalp',52],
 '03-P26':['Reversed hook at the bulb, 1904 figure','72 (67 to 77) deg','people of African descent, one follicle of two men, n = 1, parietal scalp',52],
 '03-P28':['Vertical depth of the bulb base, 1904 figure','2.63 (2.5 to 2.76) mm','people of African descent, one follicle of two men, n = 1, parietal scalp',52],
 '03-S27':['Form of the coiled follicle, first African group','','people of African descent, 24 autopsy scalps, southern Africa',53],
 '03-S34':['Out-of-plane bend and where it sits','','people of African descent, two men from Congo and Ghana with tightly coiled hair, n = 2, parietal scalp',52],
 '03-S36':['Do neighbours bend the same way?','','people of African descent, two men from Congo and Ghana with tightly coiled hair, n = 2, parietal scalp',52],
 '03-S39':['Bend against tightness of the curl','','several populations, scalp',55],
 '03-S40':['Is the curve flat (in one plane)?','','people with coiled hair, scalp',55],
 '03-W10':['Visible opening (ostium) of terminal follicles, African scalp','214 (193 to 235) um','African men, mean age 27, n = 6, occipital scalp',56],
 '04-A01':['exit angle of coiled hair at the skin','90 degrees to the skin','Zulu, autopsy scalps collected 1961-65, n = 24',57],
 '04-A02':['exit angle of coiled hair at the skin','90 degrees to the skin','Bantu-speaking people, autopsy scalps, n = 8',57],
 '04-A05':['exit angle of African and Asian hair, quoted from Lindelöf 1988','','ten patients from three ancestry groups, n = 10, scalp biopsies',58],
 '04-A06':['exit angle, occiput','52.82 (38.4 to 61.3) degrees to the skin','hair transplant patients, Pakistan (30 hairs), n = 10, level of the external occipital protuberance',59],
 '04-A07':['exit angle beside a strip scar, midline occiput','28.21 degrees to the skin','men with a donor strip scar, n = 10, midline occiput, above the scar (below: 39.19°)',60],
 '04-A08':['exit angle, donor area of two patients','35 (20 to 35) degrees to the skin','hair transplant patients, n = 2, donor area',61],
 '04-A09':['exit angle, frontal hairline','15 (10 to 20) degrees to the skin','patients, mostly not of African descent, frontal hairline',62],
 '04-A10':['exit angle, temple','10 degrees to the skin','patients, temporal hairline',62],
 '04-A11':['exit angle, mid-scalp','35 (30 to 40) degrees to the skin','patients, mid-scalp (hairline 10-20°)',63],
 '04-A12':['exit angle','25 (20 to 30) degrees to the skin','not stated, frontal hairline',64],
 '04-A13':['exit angle','35 (30 to 40) degrees to the skin','not stated, frontal scalp behind the hairline',64],
 '04-A14':['exit angle','50 (40 to 60) degrees to the skin','not stated, mid-scalp, front to back',64],
 '04-A15':['exit angle','35 (20 to 50) degrees to the skin','not stated, crown whorl',64],
 '04-A16':['exit angle','12.5 (10 to 15) degrees to the skin','not stated, temple',64],
 '04-A17':['exit angle','20 degrees to the skin','not stated, parietal side',64],
 '04-A22':['exit angle, nape','','patients, India, nape',65],
 '04-A23':['exit angle below the occipital protuberance','','patients, Korea, below the occipital protuberance',66],
 '04-A24':['exit angle on the sides and low back','','patients, Pakistan, sides and below the superior nuchal line',67],
 '04-A27':['exit angle at the infratemple edge','','Korean women, temple point to sideburn',68],
 '04-D01':['hair density, mean of three sites','190 hairs/cm2','38 adults (19 F, 19 M, 27 +- 10 y) born in central or western Africa, vertex, temporal, occipital pooled',69],
 '04-D03':['hair density','160 hairs/cm2','African descent, New York (32 F, 12 M, mean 41.9 y), n = 44, frontal, 12 cm from glabella',70],
 '04-D04':['hair density','149 hairs/cm2','African descent, New York (32 F, 12 M, mean 41.9 y), n = 44, vertex, 24 cm from glabella',70],
 '04-D05':['hair density','148 hairs/cm2','African descent, New York (32 F, 12 M, mean 41.9 y), n = 44, occipital, 30 cm from glabella',70],
 '04-D27':['hair density at a traction-damaged hairline','193.73 (14 to 349) hairs/cm2 as printed','Nigerian women with marginal traction alopecia, n = 401, frontal hairline, alopecic zone',71],
 '04-D30':['hair density','154 hairs/cm2','healthy Egyptian women 18-48 y, n = 90, temporal',72],
 '04-D32':['hair density','160.7 hairs/cm2','Boston adults (45 Asian, 37 European, 27 African descent, 6 other), 26.4 +- 10.3 y, n = 115, side of the head',73],
 '04-D36':['total hairs in a 4 mm punch','18.4 hairs per 12.57 mm2','Thai cadavers (36 M, 24 F, 39.1 +- 11.9 y), n = 60, temporoparietal, 7 cm above ear canal',74],
 '04-D40':['hair density','123.6 hairs/cm2','healthy Indian men, n = 120, temporal',75],
 '04-G01':['telogen share','18 (2 to 46) %','38 adults (19 F, 19 M, 27 +- 10 y) born in central or western Africa, vertex, temporal, occipital; higher at the temple and in men',69],
 '04-G03':['growth rate','256 (150 to 363) um/day','38 adults (19 F, 19 M, 27 +- 10 y) born in central or western Africa, no difference between sites',69],
 '04-G06':['anagen to telogen by site','91.9 (91.1 to 92.7) % anagen','Thai cadavers, n = 60, frontal, vertex, side, occiput',74],
 '04-G09':['phase durations','2 to 6 years of anagen','people in general, scalp',136],
 '04-N01':['neighbouring coily hairs disagree in direction','','coily hair, scalp stubble 2-5 mm',76],
 '04-N02':['scatter of follicle angle between neighbours','5.281 degrees','one adult, n = 25, abdomen, not scalp',77],
 '04-R01':['overall flow over the head','','children and adults, England, whole scalp',78],
 '04-R03':['nape streams turn outward or inward','49 % turning outward','people in England, n = 627, nape beside the midline',78],
 '04-R04':['direction at the front hairline','','patients, frontal hairline',79],
 '04-R05':['direction between hairline corner and temple','','patients, hairline corner to temple',79],
 '04-R06':['direction at the temple point','','patients, apex of the temple',79],
 '04-R07':['direction on the side','','not stated, parietal side',64],
 '04-R08':['direction on the back','','not stated, occipital',64],
 '04-R09':['direction from temple point to sideburn','3.5 (3 to 4) degrees behind vertical at the sideburn','Korean women, temple point to sideburn',68],
 '04-R10':['sideways skew of the front hairline','22.2 degrees toward the person\'s right','East Asian men, n = 125, frontal hairline',80],
 '04-R12':['pattern in the nape of coily hair','','coily hair, nape',76],
 '04-R13':['neighbouring follicles curve the same way in Zulu scalps','','Zulu, autopsy scalps, n = 24',57],
 '04-R15':['direction on the top, in front of the crown','','patients, top of the scalp in front of the crown',79],
 '04-S01':['shaft major axis, tightly coiled hair','100.7 um','high-curl type VI hair, South Africa (589 readings on 15-18 fibres), scalp',81],
 '04-S02':['ellipticity (major / minor), tightly coiled hair','1.7 (1.4 to 2.24) ratio','high-curl type VI hair, South Africa (589 readings on 15-18 fibres), scalp',81],
 '04-S04':['shaft cross-section area','4690 um2','African (3 hairs each), n = 18, occipital',82],
 '04-S07':['ellipticity (minor / major)','0.56 ratio','African-descent hair (Caucasian 0.71), scalp',137],
 '04-S12':['mean apparent shaft thickness, all hairs','62.7 um','healthy Egyptian women, n = 90, frontal',72],
 '04-S20':['vellus share in normal Nigerian scalp','4.85 %','Nigerian women, non-alopecic sites, n = 401, intertemporal (temple 5.42 +- 4.30)',71],
 '04-T01':['hair-bearing scalp area','492.36 (447.29 to 592.52) cm2','adults, India, n = 25, frontal to occipital hairline, down to the upper ear attachment',83],
 '04-T06':['head size: nasion to inion','35.4 cm','Boston adults, mixed ancestry, n = 115, midline over the top',73],
 '04-U01':['follicular unit density','82.4 units/cm2','healthy Egyptian women 18-48 y, n = 90, frontal',72],
 '04-U13':['follicular unit density','80.6 units/cm2 (unit not printed)','Boston adults, 27 of African descent, n = 115, side of the head',73],
 '04-U21':['Share of hair groups with 1, 2, 3, 4 and 5 or more hairs','18.2, 40.7, 28.7, 9.2 and 3.3 %, 2.4 hairs in the middle','US women, thick hairs only, n = 20, left temporal area below the vertex',85],
 '04-U23':['distance between follicular units','1 to 1.4 mm','patients, Spain, n = 50, occipital donor scalp',84],
 '04-U25':['distance between centres of neighbouring units','1 mm','US women, n = 20, left temporal area',85],
 '04-U26':['distance between hairs inside a unit','0 to 3 fibre diameters','US women, n = 20, left temporal area',85],
 '04-U29':['follicular unit density in Africans, surgeons\' figure','60 units/cm2','patients of African descent, donor scalp',86],
 '04-U37':['unit rows compared with hair flow','49 to 79 % of multi-hair units set across the flow','nonbald men, n = 100, peripheral and middle scalp',87],
 '04-U38':['follicular unit density, donor scalp','78.2 units/cm2','Indian men with pattern hair loss, n = 580, donor scalp',88],
 '04-U39':['single-hair zone at the front edge','1 cm','Korean women, surgical design, frontal hairline, temple, sideburn',68],
 '04-W01':['clockwise whorls','68.6 %','Nigerians 15-40 y, n = 500, crown',89],
 '04-W06':['clockwise and right-sided whorls','83.9 % clockwise','German children, n = 519, crown',90],
 '04-W09':['whorl distance behind the vertical ear-canal line','6.25 (1.5 to 11) cm','Korean men with pattern hair loss, n = 952, crown',91],
 '05-01':['Extraction force, one anagen hair, all regions pooled','63.1 (27.62 to 98.58) gf','Healthy adults, India, 5 men and 5 women, Scalp: frontal, vertex, occipital, parietal',92],
 '05-02':['Extraction force, one telogen hair, all regions pooled','39.86 (20.57 to 59.15) gf','Healthy adults, India, 5 men and 5 women, Scalp: frontal, vertex, occipital, parietal',92],
 '05-12':['Extraction force, one hair, phases mixed, Black African adults','39.9 (29.1 to 50.7) gf','Black African adults living in the UK, 8 women and 4 men, Top of the head',93],
 '05-15':['Hair-to-hair variation in extraction force within one person','25 (23.7 to 25.8) % of mean','White adults in the UK, Top of the head',93],
 '05-28':['Anchoring of anagen, telogen and exogen scalp hair','','Adults, Scalp',94],
 '05-30':['Exogen hairs present on normal scalp at one time','7 (0 to 7) hairs per cm2','Normal individuals, Scalp',94],
 '05-33':['Share of hairs in telogen, African-born adults','18 (9 to 27) % of hairs','Young adults from central and western Africa, Vertex, temporal, occipital scalp',95],
 '05-38':['Extraction force, anagen hair with root sheaths, chest','71 (61 to 81) gf','Living human, chest',96],
 '05-40':['Extraction force, catagen hair, chest','62 (54 to 70) gf','Living human, chest',96],
 '05-42':['Extraction force, nasal hair, person 2','0.293 (0.152 to 0.434) N','Living man, Nose',97],
 '05-43':['Time from first tension to release in hand-speed pulls, and effect of speed','0.303 to 0.83 s','Living men, Nose',97],
 '05-49':['Length of hair drawn out of the skin, anagen (telogen in notes)','4.8 mm','Pig, excised skin, Pig skin',98],
 '05-54':['Hair movement under a 2 g weight, human skin outside the body','1.8 (1.3 to 2.2) mm','Human scalp and face skin, frozen and thawed',99],
 '05-55':['Hair movement under a 2 g weight, journal version','1.9 (1.4 to 2.1) mm','Human skin outside the body, Not stated on the page',100],
 '05-57':['Recoil after a hair shaft breaks','','Human skin outside the body, Scalp and face',99],
 '05-65':['Faster pulling: more snapped shafts','','Living human, small tufts, Chest',138],
 '05-79':['Total force used in a pull test','0.25 (0.18 to 0.31) N','Operators pulling a cut bundle of 50-60 hairs, Bench',101],
 '05-80':['Hairs removed by one pull test in healthy people','0.44 (0 to 4) hairs','Adults, mostly young, 77% Caucasian-textured hair, Vertex',102],
 '05-95':['Time until 90% of plucked follicles show a new hair, crown','129 days','Living adults, Crown of the scalp',103],
 '05-96':['Mean time until a new scalp hair appears, by age group','112 to 139 days','Living adults, Scalp',103],
 '06-001':['Young\'s modulus, African hair, 65% RH','2.85 (2.69 to 3.01) GPa','1 US male, 31 y, untreated African-ancestry hair, n = 32, scalp',104],
 '06-003':['Modulus, break stress, break elongation, African hair, wet','1.22 (1.15 to 1.29) GPa (modulus); break stress 119 +/- 10 MPa; elongation 44 +/- 3 %','1 US male, 31 y, n = 38, scalp',104],
 '06-004':['Share of fibres breaking early (<20% extension), African hair, 65% RH','22 % of fibres','1 US male, 31 y, n = 32, scalp',104],
 '06-005':['Early-break share, African vs Caucasian hair, 65% RH; ellipticity','22 (22 to 26) % of fibres breaking below 22% extension','1 African-ancestry donor; Caucasian comparison from earlier TRI paper, n = 50, scalp',105],
 '06-006':['Young\'s modulus by curl class IV-VIII, African-ancestry hair, 45% RH','2670 (2670 to 3147) MPa','241 people of African descent from US, Jamaica, Ghana, Liberia, Kenya; untreated, n = 12050, scalp, 5 regions',106],
 '06-007':['Break stress by curl class IV-VIII, African-ancestry hair, 45% RH','176 (173 to 206) MPa','241 people of African descent from US, Jamaica, Ghana, Liberia, Kenya; untreated, n = 12050, scalp, 5 regions',106],
 '06-009':['Break force of type 4 fibres that broke normally, 40% RH','65 (52 to 78) gf (0.64 +/- 0.13 N)','single-source Walker type 4 virgin hair, South Africa, n = 50, scalp',107],
 '06-010':['Break force of type 4 fibres that broke prematurely (<10% strain), 40% RH','36 (28 to 44) gf (0.35 +/- 0.08 N)','single-source Walker type 4 virgin hair, South Africa, n = 50, scalp',107],
 '06-011':['Share of type 4 fibres breaking below 10% strain vs humidity','17 (2 to 17) % of fibres','single-source Walker type 4 virgin hair, South Africa, n = 50, scalp',107],
 '06-013':['Break extension distribution, very curly (type VII) hair, 60% RH','47.5 (0 to 60) % extension','single-source virgin textured hair, L\'Oreal type VII, n = 120, scalp',108],
 '06-015':['Break stress, tightly curled African hair, 65% RH and submerged','155 (127 to 183) MPa','commercial tightly curled African hair; Caucasian 194 +/- 13 dry, 180 +/- 16 wet, n = 100, scalp',139],
 '06-016':['Load to straighten one hair coil to 84 / 91 / 99% of its straight length','58 (27 to 319) dyne (0.27, 0.58, 3.19 mN)','dark brown straight hair, water-set into 8 mm coils; fibres 50-99 um, scalp',109],
 '06-020':['Yield stress versus humidity and strain rate','44 (28 to 192) MPa','1 East Asian woman, straight hair, n = 8, scalp',110],
 '06-024':['Time for held tension to halve','15 h','human hair, scalp',140],
 '06-035':['Force to cut one scalp hair with a modern razor blade, slim edge','51.8 (31 to 73) mN','Asian female scalp hair, 70-90 um, nearly round, n = 270',111],
 '06-047':['Skin rise around one hair pulled until it came out','1570 (890 to 2600) um','3 adults (1 F, 2 M, 25-30 y), forearm',112],
 '06-049':['Hair-pull force at the end of a trial (pain or hair out), arm and leg hair','235 (70 to 600) mN','7 adults, n = 29, forearm and leg',112],
 '06-050':['Local skin stiffness under a hair-sized point load','17.09 (13.63 to 20.54) um skin movement','1 adult, n = 10, forearm',113],
 '06-053':['Toe region fades with repeated stretching and returns after wetting','','curly and straight fibres, scalp',141],
 '06-055':['Straight-hair comparison: modulus, yield stress, break stress','5.1 (4.6 to 5.6) GPa (modulus)','Indian donors, seven decades of age, scalp, 2 cm above skin',114],
 '06-056':['Spacing of twist points along a tightly curled hair','4 (3 to 5) mm','3 type VI hairs from one donor, South Africa, scalp',115],
 '06-057':['Young\'s modulus of textured hair versus humidity','3.8 (1.65 to 4.2) GPa at 50-60% RH','single-source virgin textured hair, L\'Oreal type VII, scalp',108],
 '06-058':['Shape of the load-extension curve of African hair: toe and plateau','0.72 ratio (figure read)','1 African-ancestry donor, one typical curve, scalp',104],
 '06-100':['Bending modulus against stretching modulus of the same hairs','3.79 GPa bending, 3.89 GPa stretching','hair from 2 Caucasian people and Korean hair, straight, n = 12, scalp',154],
 '06-134':['Hairdressing scissors, load to cut one human hair against edge radius','0.06 (0.06 to 0.27) N at the finger ring','human hair 75-85 um thick, donor not stated; 10 cuts per condition, cut 75 mm from the screw',116],
 '06-137':['Hairdressing scissors, load to close them with nothing between the blades','0.29 (0.1 to 0.39) N at the finger ring','hairdressing scissors',116],
 '06-139':['Scissors cutting a bundle of nylon threads','4.2 (0.3 to 4.2) N at the finger ring, 10 threads of 0.2 mm','nylon threads 0.2 mm',117],
 '06-146':['Coil geometry of natural type 4 hair: hair length per turn and pitch','6.34 (6.34 to 10.43) mm of hair per turn, 4c','hair shed by volunteers aged 20-50, washed in 1% sodium lauryl sulfate and air dried; one sample per Walker type; 12-15 strands per sample, scalp',118],
 '06-080':['Sliding friction of clean hair on hair, with the scales','0.15 dry, 0.34 wet','hair of unnamed donors, drawn over a drum covered with hair, scalp',153],
 '06-147':['Force against stretch of one natural type 4 hair while its coils open','2.7 (1.3 to 17.3) mN at stretch ratio 1.00 (4b)','hair shed by volunteers aged 20-50, washed in 1% sodium lauryl sulfate and air dried; one sample per Walker type; one curve per type, n = 3, scalp',118],
 '06-148':['Yield load and break stress of one natural 4a, 4b and 4c hair','352 (250 to 393) mN at yield, 4c','hair shed by volunteers aged 20-50, washed in 1% sodium lauryl sulfate and air dried; one sample per Walker type; one curve per type, n = 3, scalp',118],
 '07-B01':['Load is not shared equally by the hairs in a combed bundle','','5 g, 32 cm tresses of about 3,000 straight Asian and Caucasian hairs, loose tress',142],
 '07-B04':['Same comb force read two ways: shared by all hairs or held by one','0.0029 to 0.118 N per hair','about 160 straight hairs between two comb teeth, loose tress',142],
 '07-H19':['A "gentle pull" between thumb and index fingertips','6.34 (5.36 to 7.32) N','three occupational therapists, 3 pulls each, fingertips on a test object, not hair',119],
 '07-H20':['Strongest pull between thumb and index fingertips before the object slipped out','14.84 (11.27 to 18.41) N','healthy adult men, Malaysia, n = 50, fingertips on a test object, not hair',119],
 '07-L01':['Friction times turning angle at which staple fibres lock and carry any pull','7.3 (at least about 7)','model yarn, 1,000 to 10,000 computed samples, not hair',152],
 '07-W04':['Bulk density of locked hair implied by a hair-order estimate','0.18 to 0.28 g/cm3','loc extensions',120],
 '07-W11':['Water held by a wet type 4 hair tress after pre-combing','1.2 g water per g dry hair','virgin Walker type 4 hair, South African supplier, 0.5 g tresses about 12 cm long, loose hair tress',121],
 '07-W17':['Weight of the locs of a record holder, dry and wet','4 pounds dry, at least 10 pounds wet','one head, very long locs, partly not grown; a report that does not say how they were weighed',155],
 '07-W15':['Density of hair fibre used in calculations','1.32 g/cm3','human scalp hair, hair fibre',122],
 '08-C01':['Scalp lightness L*, dark scalp without visible scales, US','37.2 (29.2 to 45.2) L* (CIELAB)','women 18 to 55 with Walker type 4 hair; mainly African-American (New Jersey) or Black (Cape Town), USA; about 24% of 39 had no visible scales, n = 9, scalp, three zones',123],
 '08-C02':['Scalp lightness L* between the scales, dark scalp with visible scales, US','26.7 (17.2 to 36.2) L* (CIELAB)','women 18 to 55 with Walker type 4 hair; mainly African-American (New Jersey) or Black (Cape Town), USA; about 76% of 39 had visible scales, n = 30, scalp, three zones',123],
 '08-C03':['Scalp lightness L*, dark scalp without visible scales, South Africa','26.5 (14.5 to 38.5) L* (CIELAB)','women 18 to 55 with Walker type 4 hair; mainly African-American (New Jersey) or Black (Cape Town), South Africa; about 24% of 46, n = 11, scalp, three zones',123],
 '08-C04':['Scalp lightness L* between the scales, dark scalp with visible scales, South Africa','19.3 (9.9 to 28.7) L* (CIELAB)','women 18 to 55 with Walker type 4 hair; mainly African-American (New Jersey) or Black (Cape Town), South Africa; about 76% of 46, n = 35, scalp, three zones',123],
 '08-C06':['Share of women with type 4 hair who have visible scalp scales','76 %','women 18 to 55 with Walker type 4 hair; mainly African-American (New Jersey) or Black (Cape Town), both countries, n = 85, scalp',123],
 '08-C25':['Pigment lies through the whole epidermis in black skin','','review of black skin',143],
 '08-K02':['Palette of gloss-free dark skin by lightness','30 (15 to 50) L* (CIELAB)','people who gave African ethnicity, Leeds (UK), no scalp site, n = 830, face, neck, arm, hand',124],
 '08-K12':['Base colours (no shine) for the four scalp groups and a default','','groups C01 to C04, n = 85, scalp',123],
 '08-M07':['Pale collar round a hair opening, outer width','0.37 (0.3 to 0.43) mm','woman of African descent, n = 1, scalp',125],
 '08-R14':['Scalp sebum, women in their 20s, crown','73.8 (15.6 to 132) ug/cm2','Korean women, 20s, n = 80, vertex',126],
 '08-R16':['Scalp sebum after 48 h without washing','59.32 (19.24 to 99.4) ug/cm2','Han Chinese adults, n = 79, scalp, parietal',127],
 '08-X01':['Colour of fresh skull bone: L* (a*, b* in notes)','72.5 L* (CIELAB)','fresh skulls, n = 124, skull, outer and inner surface',144],
 '08-X12':['Colour of fresh follicle grafts from an African patient','','one African patient; tissue from keloidalis bumps, n = 1, nape',145],
 '08-X13':['Colour of a fresh wet flap edge: fat and galea','','one lighter-skinned patient, n = 1, forehead hairline',146],
 '08-X14':['Colour of layers in a cadaver head','','one cadaver, n = 1, scalp, left side',147],
 '08-X15':['Where pigment sits in stained African-descent scalp','','one patient of African descent, n = 1, back and side of scalp',148],
 '09-D01':['Pressing law, soft first part: force = this x tip width x depth','0.012 (0.00649 to 0.04) N/mm2','women aged 20 to 70 y, forehead',128],
 '09-D02':['Pressing law: share of the layer thickness pressed in before it stiffens','0.1 (0 to 0.25) of thickness','women aged 20 to 70 y, forehead',128],
 '09-D03':['Pressing law: exponent of the stiffening part','1.5 (1 to 2) exponent','Chinese adults, men, mean age 33 y, n = 43, widest point of the side of the head (euryon)',129],
 '09-D04':['Pressing law: stiffness constant K for a 3 mm tip, all regions together','65 (37.8 to 112) N','Chinese adults, men, mean age 33 y, head, six regions',129],
 '09-D05':['Pressing law: K for a 3 mm tip, vertex','71 (63.8 to 81.5) N','Chinese adults, men, mean age 33 y, n = 43, vertex',129],
 '09-D06':['Pressing law: K for a 3 mm tip, upper side','111 (105 to 118) N','Chinese adults, men, mean age 33 y, n = 43, upper side',129],
 '09-D07':['Pressing law: K for a 3 mm tip, side above the ear','72.9 (68.2 to 76.1) N','Chinese adults, men, mean age 33 y, n = 43, side above the ear',129],
 '09-D08':['Pressing law: K for a 3 mm tip, back of the head','26 (19.9 to 33.2) N','Chinese adults, men, mean age 33 y, n = 43, back of the head',129],
 '09-D09':['Pressing law: K for a 3 mm tip, front hairline','96.3 (81.8 to 114) N','Chinese adults, men, mean age 33 y, n = 43, front hairline',129],
 '09-D10':['Pressing law: K for a 3 mm tip, temple','81.9 (59.4 to 114) N','Chinese adults, men, mean age 33 y, n = 43, temple',129],
 '09-D11':['Pressing law: K for a 3 mm tip, glabella','45.8 (26.4 to 76.3) N','Chinese adults, men, mean age 33 y, n = 43, glabella',129],
 '09-D12':['Pressing law: K for a 3 mm tip, front scalp midway between vertex and hairline','36.7 (24.5 to 54.9) N','Chinese adults 18 to 30 y, men, front scalp',130],
 '09-D14':['Pressing law: exponent for tip width','1.2 (1.05 to 1.82) exponent','Chinese adults 18 to 30 y, men, head',130],
 '09-D16':['Pressing law: person to person factor on K, one SD','2 (1.44 to 3) multiply or divide','adults, one curve each, head',131],
 '09-D32':['Finger on a scalp with hair, dry, static friction','0.5 (0.3 to 1) ratio','nobody: a calculation, scalp',132],
 '09-D33':['Finger on a scalp with hair, dry, sliding friction','0.4 (0.25 to 0.8) ratio','nobody: a calculation, scalp',132],
 '09-F27':['Contact area of an index finger pad against load','2.15 cm2 at 1 N','adults, n = 4, index finger pad',133],
 '09-F44':['Skin on smooth materials, static friction','0.52 ratio','adults, several body sites and contact materials, hand, forearm and others',132],
 '09-F45':['Skin on smooth materials, sliding friction','0.36 ratio','adults, several body sites and contact materials, hand, forearm and others',132],
 '09-S08':['Oil at the oiliest scalp zone in people with oily scalp','163 ug/cm2','Chinese adults chosen for oily scalp (over 75 ug/cm2), middle front of the scalp',134],
 '10-L01':['Bundle force when all fibres stretch together (equal load sharing)','','nobody: a calculation',149],
 '10-L02':['Bundle strength for Weibull fibres (Daniels)','','nobody: a calculation',150],
 '10-L06':['Slack in a bundle: fibres join one after the other','F = N k x^2 / (2 s) for slack spread evenly from 0 to s','nobody: a calculation',150]
}

/** Joins one research row with its paper.
 * @param {string} row - row number, such as 05-54 [none]
 * @returns {object} {what, found, who, source, url} [unit inside `found`]
 * @equation none, bookkeeping
 * @source `rows` and `papers`
 * @limits none
 */
function refer(row){
 const [what,found,who,paper]=rows[row],[source,url]=papers[paper]
 return Object.freeze({what,found,who,source,url})
}

/** One citation per research row, so that every number can be traced to a page.
 * @returns {object} row number: {what, found, who, source, url} [unit inside `found`]
 * @equation none, bookkeeping
 * @source copied by a script from the research files 01 to 10
 * @limits row numbers belong to research notes that are not in this repository; the link is the way to check
 */
export const references=Object.freeze(Object.fromEntries(Object.keys(rows).map(row=>[row,refer(row)])))

/** Plain words for the status letters of `layerTable`.
 * @returns {object} letter: words [none]
 * @equation none, bookkeeping
 * @source status letters of research file 01; G was added here
 * @limits none
 */
const words={M:'measured in this region',E:'copied from ',T:'textbook value, no regional measurement',S:'computed from the other layers',A:'assumed in the literature',G:'guessed between nearby readings'}

/** Which of the three words of this project belongs to a status letter of `layerTable`.
 * @returns {object} letter: measured, derived or assumption [none]
 * @equation none, bookkeeping
 * @source choice of this project: a textbook number without a measurement is called an assumption
 * @limits evidence-words
 */
const kinds={M:'measured',E:'assumption',T:'assumption',S:'derived',A:'assumption',G:'assumption'}

/** Gives an entry its citation. The first research row is used unless the entry names people of its own.
 * @param {object} entry - setting or fixed number [unit of the entry]
 * @param {boolean} setting - true for a setting with a slider, false for a fixed number [none]
 * @returns {object} the entry with who, source, url and setting [unit of the entry]
 * @equation none, bookkeeping
 * @source `references`
 * @limits evidence-nearest
 */
function cite(entry,setting){
 const first=references[entry.rows[0]],who=entry.who??first.who // not a limit: an entry may describe its people itself
 return Object.freeze({...entry,who,source:(who.startsWith('nobody')?'Nearest reading: ':'')+first.source,url:first.url,setting})
}

/** Every number of the scalp model by key: settings with a slider and fixed numbers inside the laws.
 * @returns {object} key: {group, title, unit, value, min, max, step, kind, spread, who, source, url, note, rows, setting} [unit named in each entry]
 * @equation none, bookkeeping
 * @source research files 01 to 10, row numbers in `rows`, citations in `references`
 * @limits a default is one middle value, not a person; see `limits`
 */
export const evidence=Object.freeze(Object.fromEntries([
 ...Object.entries(settings).map(([key,entry])=>[key,cite(entry,true)]),
 ...Object.entries(constants).map(([key,entry])=>[key,cite(entry,false)])
]))

/** Keys of all settings, in reading order.
 * @returns {string[]} keys of `settings` [none]
 * @equation none, bookkeeping
 * @source `settings`
 * @limits none
 */
const settingKeys=Object.keys(settings)

for(const region of Object.values(layerTable))for(const cell of Object.values(region)){
 cell.kind=kinds[cell.status]
 cell.how??=words[cell.status]+(cell.from||'') // not a limit: some cells bring words of their own
 Object.freeze(cell)
}
for(const table of [layerTable,layoutTable,pressTable])for(const region of Object.values(table))Object.freeze(region)

/** Pairs of settings where the first may never be larger than the second.
 * @returns {Array} [{low, high, why}] keys of two settings [none]
 * @equation low <= high
 * @source definition of the quantities (a sliding grip above the grip at rest has no meaning)
 * @limits only these pairs are checked; other odd combinations pass
 */
export const relations=[
 {low:'skinFriction',high:'skinFrictionStart',why:'a sliding finger cannot grip more than a resting one'},
 {low:'hairThin',high:'hairWide',why:'the short side of an oval hair cannot be longer than the long side'},
 {low:'readyShare',high:'restingShare',why:'hairs that are ready to fall are part of the resting hairs'},
 {low:'breakWeak',high:'breakNormal',why:'a weak hair cannot hold more than a sound one'}
]

/** Everything this module cuts, rounds, fills in or assumes.
 * @returns {Array} [{id, where, what, why, effect, evidence}] [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'evidence-range',where:'checkSettings',what:'A value outside its range is moved to the nearest end.',why:'The laws were only looked at inside these ranges.',effect:'Every such change is listed in `changes` with the old and the new value.',evidence:'assumption'},
 {id:'evidence-fill',where:'checkSettings',what:'A missing setting gets its default, and a value that is not a number is replaced by the default.',why:'A saved case may be older than a setting.',effect:'Missing keys are listed in `filled`, replaced values in `changes`.',evidence:'assumption'},
 {id:'evidence-unknown',where:'checkSettings',what:'A key that is not a scalp setting is left out of the result.',why:'A typing mistake must not look like a working setting.',effect:'Listed in `changes`.',evidence:'assumption'},
 {id:'evidence-pairs',where:'checkSettings, randomize',what:'Four pairs of settings keep an order (sliding grip, hair width, hairs ready to fall, weak hairs).',why:'The other order has no meaning.',effect:'checkSettings lowers the first one and reports it. randomize draws only on the allowed side of a locked partner, unless that partner stands outside its own range.',evidence:'assumption'},
 {id:'evidence-truncate',where:'randomize, drawWithin',what:'Spreads are cut at the ends of the slider.',why:'The tails of the assumed curves reach values nobody saw.',effect:'Draws follow the curve inside the range, without a pile at the ends. The mean moves a little when the range is not symmetric.',evidence:'assumption'},
 {id:'evidence-step',where:'randomize',what:'Drawn values are rounded to the slider step.',why:'So that the slider shows exactly the number that is used.',effect:'Error of at most half a step.',evidence:'assumption'},
 {id:'evidence-independent',where:'randomize',what:'Settings are drawn one by one, without links between them.',why:'No study measured them together on the same people.',effect:'A random head can mix traits of old and young people, for example thin but very springy skin.',evidence:'assumption'},
 {id:'evidence-spreads',where:'evidence',what:'Many spreads between people are assumptions, although the middle value was measured. The text of each spread says so.',why:'Most studies report one group or one hair source.',effect:'Random heads show the width of our ignorance, not a survey of real people.',evidence:'assumption'},
 {id:'evidence-mass',where:'scalpMass',what:'The mass of the sliding scalp does not follow the thickness setting.',why:'Both are separate settings so that each can be locked.',effect:'A thick scalp swings as if it had the default weight unless both are changed.',evidence:'assumption'},
 {id:'evidence-nearest',where:'cite',what:'When nobody measured a number, its source line names the nearest reading and starts with "Nearest reading".',why:'A reader needs a page to open, but the page does not show this number.',effect:'Such a link explains the choice. It does not prove it.',evidence:'assumption'},
 {id:'evidence-borrowed',where:'evidence',what:'Most numbers come from other people and often from other places: foreheads without hair, cut scalp edges, heads of the dead, Chinese, Korean, Indian and Egyptian adults.',why:'No study measured the mechanics of a scalp with coiled hair.',effect:'The `who` line of every number names the people. From people of African descent come: resting hairs, growth rate, shape and hold of the roots, hair strength, hair size, hair openings, skin colour, the turn of the whorl and a few thickness readings.',evidence:'assumption'},
 {id:'evidence-rest-stretch',where:'skinStretch',what:'Skin at rest is stretched by 1.05 in every direction. The one scalp study printed 1.05 and 1.10 for two directions.',why:'No other scalp was read, and the sheet of this model is alike in all directions. With 1.10 a small glued spot would lift 0.17 mm, half of what was measured (0.37 mm at age 20, 0.68 at 70).',effect:'A pulled scalp edge travels about 5 mm farther than on living patients. Weak suction lifts forehead skin less than measured (0.6 against 1.0 mm), strong suction as measured.',evidence:'derived'},
 {id:'evidence-one-curve',where:'skinTension, skinLock, skinShear, skinSoftness',what:'Four numbers of the skin rest on very few readings: one pull curve of a cut scalp edge with a guessed width and length, and the lift of forehead skin at one force.',why:'Nothing else was published for heads.',effect:'Stretch stiffness is known within a factor of about 2. Another set of numbers could fit the same readings.',evidence:'assumption'},
 {id:'evidence-slide',where:'slideFree, slideResistance, slideLock, slideDamping',what:'The glide over the skull is a weak spring that stiffens after 6 mm. Only the total travel at the back of the head and a friction of 0.06 on dead heads were measured.',why:'No study pulled an intact living scalp sideways and wrote down force and travel.',effect:'The scalp drifts back to the middle by itself, which friction alone would not do. Below 5 N the travel is a guess. On a first pull a dead scalp resisted about four times more than this spring.',evidence:'assumption'},
 {id:'evidence-settling',where:'relaxFastShare, relaxFastTime, relaxSlowShare, relaxSlowTime',what:'All easing comes back after the pull ends, at any force, and is the same in every layer.',why:'One rebound of forehead skin, one series of scalp wounds and one suction test of faces are all there is.',effect:'The wound study read its loss as skin that stays longer, above about 5 N. In the model a hard pull that was held for minutes is gone after about 20 minutes. After suction the skin of the model goes back faster than foreheads did: 48 % of the lift within 3 s, measured were 38.',evidence:'assumption'},
 {id:'evidence-press',where:'pressTable, pressMean, pressStiffness',what:'Force, dent and thickness come from three different groups of people. The soft first tenth and the power 1.5 were chosen. The presses took 1 to 10 s but are used as if they were instant.',why:'No study measured all three on the same heads.',effect:'Each stiffness is known within a factor of about 2. A plate test on the temple fits within 3 %, but on the forehead the law presses back 1.5 to 2.5 times too hard.',evidence:'derived'},
 {id:'evidence-hair-size',where:'hairWide, hairThin, breakNormal, breakWeak',what:'The snapping forces were carried over from thinner hair to a hair of 98 x 58 um by its area: 65 gf became 80, 36 became 52.',why:'The study of the forces (65 and 36 gf) did not print the size of its hair. The stress at which the tightest curls snap (176 MPa) and at which a hair starts to flow (115 MPa) was measured by others.',effect:'If the hair of that study was as thick as the usual hair here, real hairs snap a fifth earlier than shown.',evidence:'derived'},
 {id:'evidence-weak-pair',where:'weakShare, breakWeak',what:'Share (17 %) and force of the weak hairs come from one study with one border, 10 % stretch. The length of its pieces was not printed and is taken as 50 mm.',why:'No other study gives both.',effect:'With shorter pieces in the study, long hairs would be weak more often than shown.',evidence:'derived'},
 {id:'evidence-travel',where:'slipAt20mN, slipAtRelease',what:'The way a hair moves out of the skin rests on one reading at 2 grams and on a guess for the moment when the root lets go.',why:'The only test pulled 35 hairs in thawed skin and did not tell growing and resting ones apart.',effect:'Sets how evenly the hairs of a loc share a pull, not at which force a root lets go. A loc that is pulled as hard as two fingers can hold it (14.8 N) loses about 20 of its 640 held roots with 2.5 mm, 35 with 2 mm, 15 with 3.1 mm and 9 with 4.8 mm.',evidence:'assumption'},
 {id:'evidence-grip',where:'gripLimit',what:'The grip was measured on a pencil-shaped object held between two fingertips.',why:'Nobody measured how hard a hand can pull a loc before it slips.',effect:'It decides how hard a hand can pull at all. Thumb against the side of the finger would reach about 36 N, a loc wrapped round the hand more.',evidence:'assumption'},
 {id:'evidence-root-pictures',where:'bulbDepth, bulbDepthSpread, follicleTurn, bulbHook',what:'Depth, bend and hook were read by the builders from photographs of 14 to 21 follicles printed in 1991, and from one drawing of 1904. The photographs have no scale.',why:'No newer study measured the shape of coiled roots in the skin.',effect:'All depths move with the assumed hair width of 72 um. The spread between hairs is weaker than the middle value.',evidence:'assumption'},
 {id:'evidence-exit',where:'exitBlend, exitScatter, directionScatter',what:'The steepness of coiled hair at the skin is a blend between two reports that disagree.',why:'Surgeons describe flat angles for hair that is mostly straighter, photographs of 13 coiled roots show a middle of 77 degrees.',effect:'The setting 0.75 follows the photographs and gives a middle of 74 degrees. With 0 hairs would leave as flat as straighter hair, at 40 degrees.',evidence:'assumption'},
 {id:'evidence-hair-count',where:'hairDensity, unitDensity',what:'The number of hairs (194 per cm2) is set by the simulator and is not a setting.',why:'The loc engine fixes the number of hairs of a section.',effect:'Studies of people of African descent give 139 to 190, about 155 in the middle. Forces summed over a root may be about a quarter too high.',evidence:'assumption'},
 {id:'evidence-layers',where:'layerTable',what:'Hairline, nape and the split at the temple are guesses. The galea (0.5 mm) and the loose layer (1 mm) are the low ends of textbook ranges.',why:'Thicker ones do not fit into the 5.76 mm measured at the crown.',effect:'All errors land in the fat, which is what remains. The table shows thicker inner skin at the side than at the crown, but the one study that compared places in the same people found the opposite.',evidence:'assumption'},
 {id:'evidence-words',where:'layerTable, layoutTable',what:'Textbook values and statements of surgeons are called assumption, because no measurement is shown.',why:'Only three words are used.',effect:'The text `how` keeps the difference visible.',evidence:'assumption'}
]

/** Default value of every setting, as one flat object.
 * @returns {object} key: value [unit of each entry in `evidence`]
 * @equation none, bookkeeping
 * @source `evidence`
 * @limits fixed numbers are not included, see `constantsOf`
 */
export function defaults(){
 return Object.fromEntries(settingKeys.map(key=>[key,evidence[key].value]))
}

/** Value of every fixed number inside the laws, as one flat object.
 * @returns {object} key: value [unit of each entry in `evidence`]
 * @equation none, bookkeeping
 * @source `evidence`, entries with setting = false
 * @limits none
 */
export function constantsOf(){
 return Object.fromEntries(Object.keys(constants).map(key=>[key,evidence[key].value]))
}

/** Plain objects for the "Scalp" panel: small titled groups, each with its settings in reading order.
 * @returns {Array} [{id, title, note, settings:[{key, title, unit, value, min, max, step, kind, spread, who, source, url, note}]}] [unit named in each entry]
 * @equation none, bookkeeping
 * @source `evidence` and `groups`
 * @limits `spread` is the sentence only; the curve stays in `evidence`
 */
export function descriptors(){
 const list=Object.entries(groups).map(([title,note])=>({id:title.toLowerCase().replaceAll(' ','-'),title,note,settings:settingKeys.filter(key=>evidence[key].group===title).map(describe)}))
 return list.filter(group=>group.settings.length)
}

/** Everything a panel needs to draw one setting and to explain it.
 * @param {string} key - key of a setting [none]
 * @returns {object} {key, title, unit, value, min, max, step, kind, spread, who, source, url, note} [unit of the entry]
 * @equation none, bookkeeping
 * @source `evidence`
 * @limits none
 */
function describe(key){
 const {title,unit,value,min,max,step,kind,spread,who,source,url,note}=evidence[key]
 return {key,title,unit,value,min,max,step,kind,spread:spread.text,who,source,url,note}
}

/** Checks settings that come from outside: a saved case, a link or a program.
 * Nothing is altered in silence. Every altered or dropped value is in `changes`, every missing key in `filled`.
 * @param {object} input - settings by key, may be incomplete or missing altogether [unit of each entry in `evidence`]
 * @returns {object} {settings, changes:[{key, from, to, reason}], filled:[key]} [unit of each entry]
 * @equation none, bookkeeping
 * @source ranges from `evidence`, order of pairs from `relations`
 * @limits evidence-range, evidence-fill, evidence-unknown, evidence-pairs
 */
export function checkSettings(input){
 const settings=defaults(),changes=[],filled=[],found=input??{}
 for(const key of Object.keys(found))if(!settingKeys.includes(key))
  changes.push({key,from:found[key],to:undefined,reason:'not a scalp setting'})
 for(const key of settingKeys){
  const {value,min,max}=evidence[key],given=found[key]
  if(given===undefined){filled.push(key);continue}
  if(typeof given!=='number'||!Number.isFinite(given)){
   changes.push({key,from:given,to:value,reason:'not a number, default used'})
   continue
  }
  settings[key]=Math.min(max,Math.max(min,given))
  if(settings[key]!==given)changes.push({key,from:given,to:settings[key],reason:given<min?'below the range':'above the range'})
 }
 for(const {low,high,why} of relations)if(settings[low]>settings[high]){
  changes.push({key:low,from:settings[low],to:settings[high],reason:why})
  settings[low]=settings[high]
 }
 return {settings,changes,filled}
}

/** Value of the standard bell curve that a given share of draws stays below.
 * @param {number} share - share of draws, 0 to 1 [none]
 * @returns {number} distance from the middle in standard deviations [none]
 * @equation inverse of the normal distribution, rational fit by Acklam, relative error below 1.2e-9
 * @source P. J. Acklam 2003, checked in the test against published quantiles
 * @limits returns -Infinity at 0 and +Infinity at 1
 */
export function normalQuantile(share){
 if(share<=0)return -Infinity // not a limit: the exact end of the curve
 if(share>=1)return Infinity // not a limit: the exact end of the curve
 const tail=.02425
 if(share<tail||share>1-tail){
  const side=share<.5?1:-1,q=Math.sqrt(-2*Math.log(side>0?share:1-share))
  return side*(((((-7.784894002430293e-3*q-.3223964580411365)*q-2.400758277161838)*q-2.549732539343734)*q+4.374664141464968)*q+2.938163982698783)
   /((((7.784695709041462e-3*q+.3224671290700398)*q+2.445134137142996)*q+3.754408661907416)*q+1)
 }
 const q=share-.5,r=q*q
 return (((((-39.69683028665376*r+220.9460984245205)*r-275.9285104469687)*r+138.357751867269)*r-30.66479806614716)*r+2.506628277459239)*q
  /(((((-54.47609879822406*r+161.5858368580409)*r-155.6989798598866)*r+66.80131188771972)*r-13.28068155288572)*r+1)
}

/** Share of the standard bell curve below a value.
 * @param {number} z - distance from the middle in standard deviations [none]
 * @returns {number} share below z, 0 to 1 [none]
 * @equation polynomial 26.2.17 of Abramowitz and Stegun, error below 7.5e-8
 * @source Abramowitz and Stegun, Handbook of Mathematical Functions (1964), page 932
 * @limits absolute error 7.5e-8, so tails beyond 5 standard deviations are rough
 */
export function normalShare(z){
 const t=1/(1+.2316419*Math.abs(z))
 const tail=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))))
 return z<0?tail:1-tail
}

/** One value from the spread of a setting, cut to a range.
 * @param {object} entry - entry of `evidence` [unit of the entry]
 * @param {number} share - random number from 0 to 1 [none]
 * @param {number} low - lower end of the range [unit of the entry]
 * @param {number} high - upper end of the range [unit of the entry]
 * @returns {number} value between low and high [unit of the entry]
 * @equation x = F^-1( F(low) + share (F(high) - F(low)) ), F = distribution of the entry
 * @source shapes: lognormal and normal curves are assumptions of this project
 * @limits evidence-truncate; when the curve has no weight between low and high the nearer end is returned
 */
function drawWithin(entry,share,low,high){
 const {shape,sd,sigma}=entry.spread
 if(high<=low)return low
 if(shape==='normal'||shape==='lognormal'){
  const log=shape==='lognormal',width=log?sigma:sd
  const from=log&&low<=0?0:normalShare((log?Math.log(low/entry.value):low-entry.value)/width)
  const to=normalShare((log?Math.log(high/entry.value):high-entry.value)/width)
  if(to-from<1e-9)return entry.value<low?low:high
  const z=normalQuantile(from+share*(to-from))
  return Math.min(high,Math.max(low,log?entry.value*Math.exp(width*z):entry.value+width*z))
 }
 const a=Math.min(high,Math.max(low,entry.spread.low)),b=Math.min(high,Math.max(low,entry.spread.high))
 return shape==='loguniform'?a*(b/a)**share:a+(b-a)*share
}

/** Turns the name of a setting into a number, so that a new setting never changes the draws of the others.
 * @param {string} name - key of a setting [none]
 * @returns {number} whole number, always the same for the same name [none]
 * @equation hash = (hash xor letter) x 16777619, 32 bits, starting at 2166136261
 * @source FNV-1a, Fowler, Noll and Vo 1991
 * @limits none
 */
function nameSalt(name){
 let hash=0x811c9dc5
 for(let i=0;i<name.length;i++)hash=Math.imul(hash^name.charCodeAt(i),0x01000193)
 return hash|0
}

/** Draws every scalp setting that is not locked. Same seed and locks, same result.
 * @param {number} seed - whole number that names the draw [none]
 * @param {Set|Array|object} locks - keys to keep: a Set, a list, or an object with true values [none]
 * @param {object} current - settings now in use; locked keys are copied from here unchanged [unit of each entry]
 * @returns {object} new settings: `current` with every unlocked scalp key drawn again [unit of each entry]
 * @equation one draw per key from the curve in `spread`, see `drawWithin`
 * @source spreads from `evidence`; which are measured and which assumed is written in each spread
 * @limits evidence-truncate, evidence-step, evidence-independent, evidence-pairs
 */
export function randomize(seed,locks=[],current={}){
 const locked=new Set(typeof locks[Symbol.iterator]==='function'?locks:Object.keys(locks).filter(key=>locks[key]))
 const result={...defaults(),...current},settled=new Set(settingKeys.filter(key=>locked.has(key)))
 for(const key of settingKeys){
  if(settled.has(key))continue
  const entry=evidence[key]
  let {min,max}=entry
  for(const {low,high} of relations){
   if(key===low&&settled.has(high))max=Math.min(max,result[high])
   if(key===high&&settled.has(low))min=Math.max(min,result[low])
  }
  // A locked partner may stand outside its own range. The slider ends still hold for this key.
  min=Math.min(min,entry.max)
  max=Math.max(max,entry.min)
  const raw=drawWithin(entry,uniform(seed|0,0,nameSalt(key)),min,max)
  // Round on the grid of the slider, and stay on the allowed side of a locked partner.
  let steps=Math.round((raw-entry.min)/entry.step)
  while(entry.min+steps*entry.step>max+1e-9)steps--
  while(entry.min+steps*entry.step<min-1e-9)steps++
  const digits=(String(entry.step).split('.')[1]||'').length
  result[key]=Number((entry.min+steps*entry.step).toFixed(Math.max(digits,(String(entry.min).split('.')[1]||'').length)))
  settled.add(key)
 }
 return result
}
