// Every setting of a case in one place: starting value, range, plain name and
// what it does. The simulator validates against this list, the randomizer
// draws from it and the interface is built from it.
//
// `evidence` says where the number comes from:
//   measured    a published measurement, named in `source`
//   assumption  a modelling choice nobody has calibrated
//   derived     computed from measurements, `help` says how
//   design      a choice about the synthetic head, not a claim about hair
import {draws, extra} from './design.js'
import {rootDefaults, wearBounds} from './wear.js'
import {timeBounds} from './growth.js'
import {hasScalp, scalpBase, scalpGroups, scalpKeys, scalpSettings, startLocks} from './scalp/settings.js'
import {hairBase, hairKeys, hairSettings, hasHair, withTwins} from './hair/settings.js'
import {regions as places, squareKeys, squareSettings} from './scalp/square-settings.js'

export const crownPair = ['L01.06', 'R01.06']
export const stages = ['Starter', 'Budding', 'Teen', 'Mature', 'Rooted']
export const stageLengths = [42, 72, 109, 151, 206]
export const stageCurls = [.8, .63, .46, .3, .21]
export const stageDiameters = [6, 7, 7.5, 8, 9]
export const patterns = ['Aligned', 'Staggered', 'Uneven', 'Even', 'None']

const {rate, fibreDensity} = withTwins({'hair.growthSpeed': hairBase['hair.growthSpeed'], 'hair.density': hairBase['hair.density']}), twinsOfPerson = {rate, fibreDensity}
// The complete set of values a new case starts from.
export const base = {
  ...extra, ...rootDefaults,
  balancedOverhang: true, naturalLocking: true, joinRoots: true, cohesion: 1, cycling: true, productionKey: 0,
  fieldGrowth: true, coherentRoots: true, organicShaft: true, refinePose: true, taperRoot: true, arealRoots: true,
  // Every loc hangs down to rest by its own weight (lab/scalp/hang.js). Cases from before keep the lines that were drawn.
  hangs: true,
  idlePct: 12, hairSpreadPct: 24, count: 134, stage: 3, diameter: 8, length: 151, growth: 9,
  gravity: 9.81, seed: 2026, variation: .75, part: .35, bend: .5, patch: false, width: 1, depth: 1, frizz: .65,
  cross: false, finish: .7, curl: .3, tip: .45, pattern: 0, lengthSpread: .75, diameterSpread: .75,
  // Density of a dry loc with the air in it, as `locDensity` in lab/scalp/evidence.js. Cases from before 2027 were saved with 130.
  stiffness: .52, damping: .4, density: 230,
  // Speed of growth and hairs per cm² are those of the person, in the words of the older locs. Cases from before 2027 were saved with 0.339 and 194.
  ...twinsOfPerson,
}

// Files from before these options existed keep the behaviour they were saved with.
export const olderFileDefaults = {
  ...draws, balancedOverhang: false, naturalLocking: false, joinRoots: true, cohesion: 1, cycling: false,
  wearDays: 7, mixMm: 6, productionKey: 0, fieldGrowth: false, coherentRoots: false, organicShaft: false,
  refinePose: false, taperRoot: false, arealRoots: false, hangs: false,
}

export const stock = (stage, patch = false) => ({
  ...base, stage, length: stageLengths[stage], diameter: stageDiameters[stage], curl: stageCurls[stage], patch,
})

const design = 'design', assumption = 'assumption', measured = 'measured'

// The order of this list feeds the random draws of saved trial plans. Add new
// settings to the second list, never in between. `older`: range of these draws and
// of the older locs, where locs of their own hairs can have more.
const drawn = [
  {key: 'count', group: 'hair', label: 'Number of locs', min: 5, max: 800, step: 1, evidence: design, middle: 90, older: [24, 134],
    help: 'How many sections the scalp is parted into.', regrid: true},
  {key: 'diameter', group: 'hair', label: 'Thickness', unit: 'mm', min: 4, max: 12, step: .1, evidence: design,
    help: 'Usual width of a loc. “Thickness differences” makes some wider and some thinner.'},
  {key: 'length', group: 'hair', label: 'Length', unit: 'mm', min: 30, max: 250, step: 1, evidence: design,
    help: 'Usual length of a loc on day 0. “Length differences” makes some longer and some shorter.'},
  {key: 'growth', group: 'hair', label: 'Loose hair at the start', unit: 'mm', min: 4, max: 18, step: .5, evidence: design,
    help: 'Hair between the scalp and the locked part.'},
  {key: 'gravity', group: 'motion', label: 'Gravity', unit: 'm/s²', min: 0, max: 19.62, step: .01, evidence: measured,
    source: 'Standard gravity is 9.81 m/s².', help: 'Pull towards the ground. 9.81 is Earth.', live: true},
  {key: 'variation', group: 'vary', label: 'Shape', min: 0, max: 1, step: .01, evidence: design,
    help: 'How differently the locs bend and fall.'},
  {key: 'texture', group: 'vary', label: 'Texture by area', min: 0, max: 1, step: .01, evidence: design,
    help: 'How much texture differs across the head.'},
  {key: 'scatter', group: 'vary', label: 'Root position', min: 0, max: 1, step: .01, evidence: design,
    help: 'How far each root stands from its square’s middle.'},
  {key: 'growthSpread', group: 'vary', label: 'Loose hair by area', min: 0, max: 1, step: .01, evidence: design,
    help: 'How much loose root hair differs across the head.'},
  {key: 'part', group: 'vary', label: 'Drawn in at the root', min: 0, max: 1, step: .01, evidence: design,
    help: 'How far loose hair leans towards its loc. The parting lines keep their width.'},
  {key: 'frizz', group: 'vary', label: 'Flyaways', min: 0, max: 1, step: .01, evidence: design,
    help: 'Loose hairs that stand away from the loc.'},
  {key: 'curl', group: 'vary', label: 'Coil size', min: 0, max: 1, step: .01, evidence: design,
    help: 'How wide the loc winds around its own path.'},
  {key: 'tip', group: 'vary', label: 'Open ends', min: 0, max: 1, step: .01, evidence: design,
    help: 'How loose and frayed the tips are.'},
  {key: 'finish', group: 'vary', label: 'Neat roots', min: 0, max: 1, step: .01, evidence: design,
    help: 'How tidy the hair lies at the root.'},
  {key: 'bend', group: 'vary', label: 'Waves', min: 0, max: 1, step: .01, evidence: design,
    help: 'Gentle waves along the length.'},
  {key: 'lengthSpread', group: 'vary', label: 'Length differences', min: 0, max: 1, step: .01, evidence: design,
    help: 'How much the lengths differ from loc to loc.'},
  {key: 'diameterSpread', group: 'vary', label: 'Thickness differences', min: 0, max: 1, step: .01, evidence: design,
    help: 'How much the widths differ from loc to loc.'},
  {key: 'slack', group: 'crossing', label: 'Test strand slack', unit: 'mm', min: 0, max: 18, step: .5, evidence: design,
    help: 'How far the test strand stands off the scalp.'},
  {key: 'width', group: 'head', label: 'Head width', unit: '×', min: .92, max: 1.08, step: .01, evidence: design,
    help: 'Scales the head from ear to ear.'},
  {key: 'depth', group: 'head', label: 'Head depth', unit: '×', min: .92, max: 1.08, step: .01, evidence: design,
    help: 'Scales the head from forehead to back.'},
  {key: 'stiffness', group: 'material', label: 'Stiffness', min: 0, max: 1, step: .01, evidence: assumption,
    help: 'Resistance to bending. Not calibrated on real locs.', live: true},
  {key: 'damping', group: 'material', label: 'Damping', min: 0, max: 1, step: .01, evidence: assumption,
    help: 'How quickly a swing dies out. Not calibrated on real locs.', live: true},
  {key: 'density', group: 'material', label: 'Density', unit: 'kg/m³', min: 40, max: 300, step: 1, evidence: assumption,
    help: 'Mass of a dry loc for its size. The air in it is part of the size. The number follows from what one seller of locs writes. Nobody has published a weighed loc. A loc made of real hairs weighs what its hairs weigh.', live: true},
]

const loussouarn = 'Loussouarn et al. 2016, DOI 10.1684/ejd.2015.2726'
const day = timeBounds.ageDays
const time = (key, extras) => {
  const [min, max, step] = timeBounds[key] ?? wearBounds[key]
  return {key, group: 'growth', min, max, step, evidence: assumption, held: true, ...extras}
}
const growing = [
  time('ageDays', {label: 'Time since day 0', unit: 'days', evidence: design, help: 'Whole days of growth after the start.', dated: true}),
  time('rate', {label: 'Growth speed', unit: 'mm/day', evidence: measured, source: loussouarn,
    help: 'Average length each growing hair adds per day.'}),
  time('serviceDay', {label: 'Retwist on day', unit: 'days', evidence: design, dated: true,
    help: 'Gathers loose hair into the loc once.', optional: true}),
  time('capture', {label: 'Hair gathered', unit: '×100 %', help: 'Share of the loose hair the retwist takes up.', share: true}),
  time('separationDay', {label: 'Separate roots on day', unit: 'days', evidence: design, dated: true, optional: true,
    help: 'Reduces the spread across the parts once.'}),
  {key: 'cohesion', group: 'growth', label: 'Locking strength', unit: '×', min: 0, max: 2, step: .05, evidence: assumption,
    held: true, help: 'How strongly touching coils hold on to each other. 1× is the starting assumption.'},
  time('wearDays', {label: 'Loosens halfway in', unit: 'days', help: 'Time until the roots have relaxed halfway.'}),
  time('mixMm', {label: 'Spread across the part', unit: 'mm', help: 'How far a loose tuft tries to reach sideways.'}),
  time('idlePct', {label: 'Resting hairs', unit: '%', evidence: measured, source: loussouarn,
    help: 'Share of hairs that rest at the start. Resting hairs do not grow. 427 people of African descent had 12 % on average, most of them between about 5 and 20 % (Loussouarn 2016). An older study of 38 African adults found 18 %.'}),
  time('hairSpreadPct', {label: 'Difference between hairs', unit: '%', help: 'How much the rate differs inside one loc.'}),
  time('fibreDensity', {label: 'Hairs per cm²', unit: '/cm²', evidence: measured, source: loussouarn,
    help: 'Root hairs on each square centimetre of scalp.'}),
  time('projection', {label: 'Growth that lengthens the loc', unit: '×100 %', share: true,
    help: 'How much of a hair’s growth lengthens the loc. Coiled hair adds less to the loc than its own length.'}),
  time('rateSpread', {label: 'Difference between locs', unit: '×100 %', share: true,
    help: 'How much the rate differs from loc to loc.'}),
]

export const settings = [...drawn, ...growing]
// The living scalp has its own list. In a case its settings stand beside the
// others, under names like `scalp.skinStretch`. See lab/scalp/evidence.js.
export {hasScalp, scalpBase, scalpGroups, scalpKeys, scalpSettings}
// So has the growth engine, under names like `hair.growthSpeed`. See lab/hair/variables.js.
export {hairBase, hairKeys, hairSettings, hasHair, withTwins}
// And of the square in the view of the scalp, see lab/scalp/square-settings.js.
export {places, squareKeys, squareSettings}
export const setting = Object.fromEntries([...settings, ...scalpSettings, ...hairSettings, ...squareSettings].map(item => [item.key, item]))
const ofOlder = Object.fromEntries(settings.filter(item => item.older).map(({older: [min, max], middle, ...item}) => [item.key, {...item, min, max}]))
/** A setting as locs of their own hairs have it (`own`), or the older ones, which can have less of some. */
export const settingOf = (key, own = true) => !own && ofOlder[key] || setting[key]

export const switches = [
  {key: 'naturalLocking', label: 'Natural locking', help: 'Touching coils slowly bind, even without a retwist.', needs: ['arealRoots', 'coherentRoots']},
  {key: 'joinRoots', label: 'Neighbours can marry', help: 'Loose hair between two locs can join them.', needs: ['naturalLocking']},
  {key: 'cycling', label: 'Hair growth cycles', help: 'Each hair grows, rests and falls out by itself.', needs: ['arealRoots']},
  {key: 'fieldGrowth', label: 'Uneven growth', help: 'Coils and loosening differ from tuft to tuft.', needs: ['coherentRoots']},
  {key: 'coherentRoots', label: 'Roots loosen over time', help: 'Loose hair relaxes and spreads after a retwist.'},
  {key: 'organicShaft', label: 'Irregular winding', help: 'The surface winds unevenly, as on real locs.'},
]

// [low, high, step] of everything the randomizer may draw, in the fixed order.
export const specs = Object.fromEntries(drawn.map(({key, min, max, step, older: [low, high] = [min, max]}) => [key, [low, high, step]]))
export const lockable = ['stage', 'pattern', ...Object.keys(specs), ...scalpKeys, ...hairKeys]
export const startingLocks = ['gravity', 'density', 'damping', 'stiffness', 'width', 'depth', ...startLocks]
export const liveKeys = drawn.filter(item => item.live).map(item => item.key)

const plain = {
  cohesion: [0, 2, .05], stage: [0, 4, 1], pattern: [0, 4, 1], seed: [1, 2147483646, 1],
  lengthKey: [0, 2147483646, 1], growthKey: [0, 2147483646, 1], productionKey: [0, 2147483646, 1],
}
const ofScalp = Object.fromEntries([...scalpSettings, ...hairSettings].map(({key, min, max, step}) => [key, [min, max, step]]))
const possible = Object.fromEntries(drawn.map(({key, min, max, step}) => [key, [min, max, step]]))
// The older locs all get nearly the same width, so they need sections of nearly the same size.
const possibleOlder = {...specs, pattern: [0, patterns.length - 2, 1]}
/** [low, high, step] of a setting, for locs of their own hairs or for the older ones. */
export const bounds = (key, own = true) => (own ? possible : possibleOlder)[key] ?? timeBounds[key] ?? wearBounds[key] ?? plain[key] ?? ofScalp[key]
export const longestDay = day[1]
