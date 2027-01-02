// What the Scalp view can set, and where its square can lie.
//
// Only lists, so that the page can read them without the simulator.

/** One degree. The page shows angles in degrees, so their sliders go from one whole degree to the next.
 * @type {number} [rad]
 */
const degree = Math.PI / 180

/** The settings of the square, in the form of lab/settings.js. All other settings belong to the head and are the same in every view.
 * @returns {object[]} entries {key, group, panel, label, help, unit, value, min, max, step, evidence} [unit named in each entry]
 * @equation none, bookkeeping
 * @source this file; the crown is where most hairs are counted
 * @limits none
 */
export const squareSettings = [
  {key: 'square.hairMm', group: 'square', panel: 'hair', label: 'Hair cut on day 0 to', help: 'Length of the hair when time starts. Measured from the skin on. From then on the hair grows.', unit: 'mm', value: 6, min: 2, max: 300, step: 1, evidence: 'input'},
  {key: 'square.side', group: 'square', panel: 'place', label: 'Size of the square', help: 'Length of one side, measured along the skin.', unit: 'mm', value: 20, min: 10, max: 40, step: 1, evidence: 'input'},
  {key: 'square.u', group: 'square', panel: 'place', label: 'From side to side', help: 'Moves the square from side to side. Counted as the angle from the middle of the head. Minus is the side of the locs whose names start with L.', unit: 'rad', value: 0, min: -69 * degree, max: 69 * degree, step: degree, evidence: 'input'},
  {key: 'square.v', group: 'square', panel: 'place', label: 'From front to back', help: 'Moves the square to the front or back. Counted as the angle from the top of the head. Minus is towards the forehead.', unit: 'rad', value: .35, min: -58 * degree, max: 121 * degree, step: degree, evidence: 'input'},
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
