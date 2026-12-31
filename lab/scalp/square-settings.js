// What the Scalp view can set, where its square can lie, and what it leaves out.
//
// Only lists, so that the page can read them without the simulator.
import {crowdList} from '../hair/crowds/list.js'

// The patch that most heads get. Its size and the length of its hairs stand in the notes below.
const [solved] = crowdList

/** Everything that this file cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file; the entries about solved patches: lab/hair/crowd.js
 * @limits covers this file only
 */
export const limits = [
  {id: 'square-single', where: 'Square.advance', what: 'The hairs of the square do not push, hook or hold each other. The hair in the hand passes through its neighbours.', why: 'A hold between tangled hairs would have to be worked out for hundreds of hairs in every step.', effect: 'A pull takes no neighbour along, except through the skin. On a real head with tight coils some come along, and the pull at the root is smaller than the pull of the hand.', evidence: 'assumption'},
  {id: 'square-solved', where: 'standOf', what: 'How the hairs lie among each other was solved for one coil, 4C with 6.34 mm of hair per turn, and for 217 hairs per square centimetre. Other coils are the same hair made wider or lower.', why: 'One patch takes minutes to hours to solve.', effect: 'Much looser coils lie too much like tight ones, and thin or dense hair leans on its neighbours as hair of the usual density does.', evidence: 'derived'},
  {id: 'square-repeat', where: 'standOf', what: `The solved patch is laid side by side, and hair of more than ${solved.lengthMm} mm goes on with its own upper part.`, why: 'The patch is smaller than the square, and its hairs are shorter than hair can get.', effect: `The same hairs come back every ${solved.wrap} mm. Long loose hair would sag and lean more than it does here.`, evidence: 'derived'},
  {id: 'square-lower', where: 'standOf', what: 'Short, cut and regrown hair lies like the lower part of long hair. In its first 4 mm each hair is led from its real hole to its solved place, half a millimetre on average.', why: 'The patch was solved for long hair on holes of its own.', effect: 'Cut hair stands a little more upright than it would on its own.', evidence: 'derived'},
  {id: 'square-flat', where: 'standOf', what: 'The patch was solved on flat skin. The head is round.', why: 'A patch is used at every place of the head.', effect: 'Here and there two hairs run through each other: a hair of 38 mm does so in 1.7 places on average.', evidence: 'derived'},
  {id: 'square-gap', where: 'Square.advance', what: 'The neighbours do not move when a hair has gone.', why: 'The patch is a picture at rest.', effect: 'A hair that comes out leaves its place open.', evidence: 'derived'},
  {id: 'square-ride', where: 'poreMove', what: 'A standing hair rides on its hole as a whole and turns with the skin there.', why: 'It is not worked out how it swings.', effect: 'The upper part of a long hair moves a little too far when the skin tilts.', evidence: 'derived'},
  {id: 'square-rest', where: 'Square.advance', what: 'Standing hairs neither hang nor swing when the clock runs or the head is turned.', why: 'Their shape is one at rest, upright on the head.', effect: 'Only the hair in the hand and loose hairs feel gravity.', evidence: 'derived'},
  {id: 'square-tent', where: 'Square.advance', what: 'How high the skin rises under one pulled hair follows from hairs pulled on forearms and from a suction test made on head and forearm.', why: 'Nobody has measured it on a scalp.', effect: 'At the crown 0.4 mm at 0.02 N and 1.4 mm at 0.1 N, within 18 % of the forearm carried over to the head, see site-one-hair in site.js. Nothing in this file depends on that height.', evidence: 'derived'},
  {id: 'square-sides', where: 'boxOf', what: 'The sides of the square follow the grid of the head map.', why: 'All places of the scalp are laid out on that grid.', effect: 'At the sides of the head the square is narrower on top than below.', evidence: 'derived'},
  {id: 'square-edge', where: 'boxOf', what: 'The square stops at the edge of the hair.', why: 'There are no roots beyond it.', effect: 'A place near the hairline is moved until the whole square fits.', evidence: 'derived'},
  {id: 'square-place', where: 'Square.diary', what: 'A hair that was pulled out is missing only in the square in which it was pulled.', why: 'A hair is known by its number in the square.', effect: 'A square that overlaps an earlier one shows all its hairs. The earlier one still has its empty holes when the square goes back there.', evidence: 'derived'},
  {id: 'square-cut', where: 'standOf', what: 'All hair was cut to one length on day 0. From then on every hole keeps its own time.', why: 'The length is something to set.', effect: 'The ends are even on day 0.', evidence: 'assumption'},
  {id: 'square-care', where: 'eventsHere', what: 'Of what is done to the head on certain days, three things reach the hair of the square: cutting loose hair, a sudden shedding and the birth of a child. Washing, sleep and rain do not.', why: 'The solved patch is a picture at rest.', effect: 'After a wash or a night the hair of the square lies as before.', evidence: 'derived'},
  {id: 'square-curve', where: 'Square.findHair', what: 'The pointer looks at straight pieces of half a millimetre. The picture draws a smooth curve through the same points.', why: 'Speed.', effect: 'Up to 0.03 mm, less than half a hair.', evidence: 'derived'},
  {id: 'square-cover', where: 'Square.findHair', what: 'As soon as the pointer covers a hair, only a hair in front of it can still win.', why: 'The hand takes what the eye sees under the pointer.', effect: 'A hair a little beside the pointer is taken only when none lies under it.', evidence: 'derived'},
  {id: 'square-stub', where: 'Square.standing', what: 'On the day on which a hair snaps or is cut, its stub is drawn to its last whole piece of about half a millimetre.', why: 'The drawing of the day stays, only pieces of it are hidden.', effect: 'The stub looks up to half a millimetre too short until the next day.', evidence: 'derived'},
  {id: 'square-over', where: 'Square.replant', what: 'A hair that is out goes back to its place among the others when days pass. One that has become too short to hold stays there.', why: 'Its new length has no shape in the hand.', effect: 'The shape that a hand gave it is gone.', evidence: 'derived'},
  {id: 'square-kept', where: 'Square.standFor', what: 'The last six squares are remembered. Without a list of its own a square has no lost hairs.', why: 'Undo and previews have to answer at once.', effect: 'An older one is made again, with the same numbers.', evidence: 'derived'},
  {id: 'square-usual', where: 'Square.dressed, Square.checked', what: 'A case without the four settings of the square gets their usual values.', why: 'Cases of the other views do not have them.', effect: 'A head from another view shows its crown first.', evidence: 'derived'},
  {id: 'square-file', where: 'Square.restore, checkOut', what: 'A file may leave out what was not used: loose hairs, lost hairs, the thickness of the hand. Names, sizes, lengths and numbers of every hair that was out are checked.', why: 'Small files stay readable.', effect: 'A file that says something impossible is turned down as a whole.', evidence: 'derived'},
  {id: 'square-most', where: 'Square.takeHair', what: 'At most 32 hairs can be out at once.', why: 'Each one is solved in every step.', effect: 'Put one back to take another.', evidence: 'derived'},
]

/** The settings of the square, in the form of lab/settings.js. All other settings belong to the head and are the same in every view.
 * @returns {object[]} entries {key, group, panel, label, help, unit, value, min, max, step, evidence} [unit named in each entry]
 * @equation none, bookkeeping
 * @source this file; the crown is where most hairs are counted
 * @limits none
 */
export const squareSettings = [
  {key: 'square.hairMm', group: 'square', panel: 'hair', label: 'Hair cut on day 0 to', help: 'Length out of the skin when time starts. From then on the hair grows.', unit: 'mm', value: 20, min: 2, max: 300, step: 1, evidence: 'input'},
  {key: 'square.side', group: 'square', panel: 'place', label: 'Size of the square', help: 'Length of one side, measured along the skin.', unit: 'mm', value: 20, min: 10, max: 40, step: 1, evidence: 'input'},
  {key: 'square.u', group: 'square', panel: 'place', label: 'From side to side', help: 'Angle from the middle of the head. Minus is the side of the locs whose names start with L.', unit: 'rad', value: 0, min: -1.2, max: 1.2, step: .01, evidence: 'input'},
  {key: 'square.v', group: 'square', panel: 'place', label: 'From front to back', help: 'Angle from the top of the head. Minus is towards the forehead.', unit: 'rad', value: .35, min: -1, max: 2.1, step: .01, evidence: 'input'},
]
/** Names of these settings.
 * @returns {string[]} the four keys [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
export const squareKeys = squareSettings.map(item => item.key)

/** Settings of the head and of its hair that change the hair of the square. The others belong to locs: how they are made, retwisted, washed and slept on.
 * @returns {string[]} keys of lab/settings.js [none]
 * @equation none, bookkeeping
 * @source measured: lab/scalp/square.test.mjs changes every setting and compares the hair of the square
 * @limits square-solved, square-care; the skin and the roots have settings of their own, all of which count here too
 */
export const squareUses = [
  'width', 'depth',
  ...['age', 'turnMm', 'coilRise', 'density', 'newHairMm', 'thinning', 'whiteShare', 'growthSpeed', 'growMonths', 'growSpread', 'shortShare', 'restMonths', 'restSpread', 'fallDays',
    'gapChance', 'gapMonths', 'gapSpread', 'holeLoss', 'speedSpread', 'speedThickness', 'season', 'startDayOfYear', 'oldSlowing'].map(key => 'hair.' + key),
]

/** Places that the view offers by name.
 * @returns {object[]} entries {id, label, at}: name, words for the screen, middle of the square from side to side and from front to back [none, none, rad]
 * @equation none, bookkeeping
 * @source `spots` in lab/hair/areas.js for all but the whorl, `whorl` in regions.js
 * @limits left is the side of the locs whose names start with L, as seen from the front
 */
export const regions = [
  {id: 'front', label: 'Front', at: [0, -.8]},
  {id: 'crown', label: 'Crown', at: [0, .35]},
  {id: 'whorl', label: 'Whorl', at: [0, .82]},
  {id: 'back', label: 'Back', at: [0, 1.35]},
  {id: 'nape', label: 'Nape', at: [0, 1.95]},
  {id: 'left', label: 'Left side', at: [-.95, .1]},
  {id: 'right', label: 'Right side', at: [.95, .1]},
]
